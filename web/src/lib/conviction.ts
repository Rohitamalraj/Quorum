// Client copy of the server's conviction maths (server/src/conviction.ts).
// Continuous conviction voting: dC/dt = S - kC, so C approaches S/k while support is held
// and halves every half-life after it is withdrawn. Units: CKB-days.

const DAY_MS = 86_400_000;

export interface Params {
  halfLifeDays: number;
  /** Demo clock multiplier: conviction time per wall-clock time. 1 = real. */
  timeScale: number;
}

export interface Interval {
  amountCkb: number;
  from: number;
  to: number | null;
}

export const decay = (p: Params) => Math.LN2 / p.halfLifeDays;

function step(c: number, stake: number, dtDays: number, k: number) {
  if (dtDays <= 0) return c;
  const target = stake / k;
  return target + (c - target) * Math.exp(-k * dtDays);
}

/** Conviction and live stake at `at` (wall-clock ms). */
export function convictionAt(intervals: Interval[], at: number, p: Params) {
  const k = decay(p);
  const events: { t: number; d: number }[] = [];
  for (const iv of intervals) {
    if (iv.from >= at) continue;
    events.push({ t: iv.from, d: iv.amountCkb });
    if (iv.to !== null && iv.to < at) events.push({ t: iv.to, d: -iv.amountCkb });
  }
  events.sort((a, b) => a.t - b.t);
  let c = 0, stake = 0, t = events.length ? events[0].t : at;
  for (const e of events) {
    c = step(c, stake, ((e.t - t) * p.timeScale) / DAY_MS, k);
    stake += e.d;
    t = e.t;
  }
  c = step(c, stake, ((at - t) * p.timeScale) / DAY_MS, k);
  return { conviction: c, stake: Math.max(0, stake) };
}

/** Sample conviction over [from, to] at n points. */
export function series(intervals: Interval[], from: number, to: number, n: number, p: Params) {
  const out: { t: number; v: number }[] = [];
  for (let i = 0; i <= n; i++) {
    const t = from + ((to - from) * i) / n;
    out.push({ t, v: convictionAt(intervals, t, p).conviction });
  }
  return out;
}

/** Conviction after holding `stake` steadily for `days` from zero. */
export const heldFor = (stake: number, days: number, k: number) => (stake / k) * (1 - Math.exp(-k * days));

/** Days for a steady `stake` to reach `target` from zero; null if it never will. */
export function daysToReach(stake: number, target: number, k: number): number | null {
  if (k === 0) return stake > 0 ? target / stake : null;
  if (stake / k <= target) return null;
  return -Math.log(1 - (target * k) / stake) / k;
}

export const DAY = DAY_MS;
