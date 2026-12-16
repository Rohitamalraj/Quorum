// Conviction voting maths, continuous-time form.
//
// Discrete conviction voting is  C(t+1) = a*C(t) + S.  In continuous time that is
// dC/dt = S - k*C, whose exact solution over a step dt with constant stake S is
//   C(t+dt) = S/k + (C(t) - S/k) * e^(-k*dt).
// Conviction approaches S/k while support is held and halves every half-life after
// it is withdrawn. Units: CKB-days.
import { config } from "./config.ts";

const DAY_MS = 86_400_000;

export interface StakeInterval {
  amountCkb: number;
  /** Wall-clock ms. */
  from: number;
  /** Wall-clock ms, or null while still held. */
  to: number | null;
}

export const decayPerDay = (): number => Math.LN2 / config.conviction.halfLifeDays;

/** Convert a wall-clock span to conviction-clock days. */
const days = (ms: number): number => (ms * config.conviction.timeScale) / DAY_MS;

/** Conviction at `at` from a set of stake intervals, plus the stake live at `at`. */
export function convictionAt(intervals: StakeInterval[], at: number): { conviction: number; stake: number } {
  const k = decayPerDay();
  const events: { t: number; d: number }[] = [];
  for (const iv of intervals) {
    if (iv.from >= at) continue;
    events.push({ t: iv.from, d: iv.amountCkb });
    if (iv.to !== null && iv.to < at) events.push({ t: iv.to, d: -iv.amountCkb });
  }
  events.sort((a, b) => a.t - b.t);

  let c = 0;
  let stake = 0;
  let t = events.length ? events[0].t : at;
  for (const e of events) {
    c = step(c, stake, days(e.t - t), k);
    stake += e.d;
    t = e.t;
  }
  c = step(c, stake, days(at - t), k);
  return { conviction: c, stake: Math.max(0, stake) };
}

function step(c: number, stake: number, dtDays: number, k: number): number {
  if (dtDays <= 0) return c;
  const target = stake / k;
  return target + (c - target) * Math.exp(-k * dtDays);
}

/**
 * Support a proposal must sustain to pass, following 1Hive's threshold:
 *   S* = rho * electorate / (beta - ask/fund)^2
 * Bigger asks need disproportionately more support; asks at or above beta*fund can never pass.
 */
export function requiredStakeCkb(askCkb: number): number {
  const { weight, electorateCkb, maxRatio, fundCkb } = config.conviction;
  const share = askCkb / fundCkb;
  if (share >= maxRatio) return Infinity;
  return (weight * electorateCkb) / (maxRatio - share) ** 2;
}

/** Conviction a proposal must reach: the steady state of its required stake. */
export function thresholdFor(askCkb: number): number {
  return requiredStakeCkb(askCkb) / decayPerDay();
}

/**
 * Wall-clock ms from `at` until conviction crosses `threshold` if the current stake stays.
 * null if it never will.
 */
export function etaToThreshold(conviction: number, stake: number, threshold: number): number | null {
  if (conviction >= threshold) return 0;
  const k = decayPerDay();
  const target = stake / k;
  if (target <= threshold) return null;
  const dtDays = Math.log((target - conviction) / (target - threshold)) / k;
  return (dtDays * DAY_MS) / config.conviction.timeScale;
}
