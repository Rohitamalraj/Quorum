"use client";
import { duration } from "@/lib/format";
import type { ProposalView } from "@/lib/api";

export function ConvictionBar({ p, large = false }: { p: ProposalView; large?: boolean }) {
  const pct = Math.round(p.progress * 1000) / 10;
  const passed = !!p.passed_at;
  let note: string;
  if (passed) note = "Passed";
  else if (p.stakeCkb === 0) note = p.conviction > 0 ? "No live support · fading" : "No support yet";
  else if (p.etaMs === null) note = "Growing, but current support won't reach the threshold";
  else note = `Passes in ~${duration(p.etaMs)} if support holds`;

  return (
    <div className={`cbar ${large ? "large" : ""}`}>
      <div className="track" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
        <div className={`fill ${passed ? "passed" : ""}`} style={{ width: `${Math.max(pct, 0.4)}%` }} />
      </div>
      <div className="cbar-meta">
        <span className="pct">{pct.toFixed(pct < 10 ? 1 : 0)}%</span>
        <span className="muted">{note}</span>
      </div>
    </div>
  );
}
