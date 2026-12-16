"use client";
// Live conviction for one proposal, recomputed every second in the browser from the same
// hold intervals the server uses, so the bar climbs smoothly between polls.
import { useEffect, useState } from "react";
import { api, type ProposalDetail, type PublicConfig } from "@/lib/api";
import { convictionAt, DAY, decay, type Interval } from "@/lib/conviction";
import { LineChart } from "@/components/LineChart";
import { useNow } from "@/lib/hooks";
import { duration } from "@/lib/format";

let cfgPromise: Promise<PublicConfig> | null = null;
const getConfig = () => (cfgPromise ??= api.config());

export function intervalsOf(p: ProposalDetail): Interval[] {
  return p.backings.flatMap((b) =>
    b.holds.filter((h) => h.heldAt).map((h) => ({ amountCkb: b.amountCkb, from: h.heldAt!, to: h.endedAt })));
}

export function ConvictionLive({ p }: { p: ProposalDetail }) {
  const [cfg, setCfg] = useState<PublicConfig | null>(null);
  useEffect(() => { getConfig().then(setCfg); }, []);
  const now = useNow(1000);
  if (!cfg) return null;

  const params = { halfLifeDays: cfg.conviction.halfLifeDays, timeScale: cfg.conviction.timeScale };
  const k = decay(params);
  const ivs = intervalsOf(p);
  const { conviction, stake } = convictionAt(ivs, now, params);
  const threshold = p.threshold;
  const progress = Number.isFinite(threshold) ? Math.min(1, conviction / threshold) : 0;
  const passed = !!p.passed_at || progress >= 1;

  // ETA if today's stake holds (wall-clock ms).
  const target = stake / k;
  const etaMs = passed ? 0 : target > threshold
    ? (Math.log((target - conviction) / (target - threshold)) / k) * DAY / params.timeScale : null;

  const start = ivs.length ? Math.min(...ivs.map((i) => i.from)) : now - DAY;
  const pastSpan = Math.max(now - start, 60_000);
  // Project far enough to show the crossing (capped at 30 days of wall time).
  const futureSpan = etaMs
    ? Math.min(etaMs * 1.2, 30 * DAY)
    : Math.max(pastSpan, (2 * params.halfLifeDays * DAY) / params.timeScale);
  const N = 60;
  const past = Array.from({ length: N + 1 }, (_, i) => start + (pastSpan * i) / N)
    .map((t) => ({ x: t, y: convictionAt(ivs, t, params).conviction }));
  const fut = Array.from({ length: N + 1 }, (_, i) => now + (futureSpan * i) / N).map((t) => {
    const dt = ((t - now) * params.timeScale) / DAY;
    return { x: t, y: target + (conviction - target) * Math.exp(-k * dt) };
  });

  const pct = Math.round(progress * 1000) / 10;
  let note: string;
  if (passed) note = "Passed";
  else if (stake === 0) note = conviction > 0 ? "No live support, fading" : "No support yet";
  else if (etaMs === null) note = `Climbing, but ${stake} CKB held can't reach the threshold. It needs more than ${Math.ceil(p.requiredStakeCkb)} CKB.`;
  else note = `Passes in about ${duration(etaMs)} if today's support holds`;

  const fmtT = (t: number) => {
    const span = pastSpan + futureSpan;
    const d = new Date(t);
    return span > 2 * DAY ? d.toLocaleDateString(undefined, { month: "short", day: "numeric" })
      : d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
  };

  return (
    <div className="panel">
      <div className="cbar large">
        <div className="track" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
          <div className={`fill live ${passed ? "passed" : ""}`} style={{ width: `${Math.max(pct, 0.4)}%` }} />
        </div>
        <div className="cbar-meta">
          <span className="pct">{pct.toFixed(pct < 10 ? 2 : 1)}%</span>
          <span className="muted">{note}</span>
        </div>
      </div>
      <div className="stats">
        <span><strong>{stake}</strong> CKB held now</span>
        <span><strong>{p.supporters}</strong> supporters</span>
        <span><strong>{conviction.toFixed(3)}</strong> of {threshold.toFixed(0)} CKB-days</span>
      </div>
      {ivs.length > 0 && (
        <LineChart
          ariaLabel="Conviction over time with projection"
          height={200}
          series={[
            { id: "past", label: "Conviction", color: "var(--series-1)", points: past },
            { id: "proj", label: "If support holds", color: "var(--series-1)", points: fut, dashed: true },
          ]}
          threshold={{ y: threshold, label: "Threshold" }}
          marker={{ x: now, label: "now" }}
          formatX={fmtT}
          formatY={(y) => (y < 10 ? y.toFixed(2) : y.toFixed(0))}
        />
      )}
      {params.timeScale !== 1 && (
        <p className="muted small">Demo clock: conviction runs {params.timeScale}× faster than real time.</p>
      )}
    </div>
  );
}
