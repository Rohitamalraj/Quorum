import { test } from "node:test";
import assert from "node:assert/strict";
import { convictionAt, decayPerDay, etaToThreshold, requiredStakeCkb, thresholdFor } from "../src/conviction.ts";

const H = 3600_000;
const now = 1_000 * 24 * H;

test("brief §10: 10 CKB held 72h outweighs 100 CKB held 2h", () => {
  const A = convictionAt([{ amountCkb: 10, from: now - 72 * H, to: null }], now).conviction;
  const B = convictionAt([{ amountCkb: 100, from: now - 2 * H, to: null }], now).conviction;
  const C = convictionAt([{ amountCkb: 10, from: now - 2 * H, to: null }], now).conviction;
  assert.ok(A > B, `A=${A} B=${B}`);
  assert.ok(B > C);
});

test("conviction approaches stake/k and halves one half-life after withdrawal", () => {
  const long = convictionAt([{ amountCkb: 50, from: now - 365 * 24 * H, to: null }], now);
  assert.ok(Math.abs(long.conviction - 50 / decayPerDay()) < 1e-6);
  const peak = 50 / decayPerDay();
  const after = convictionAt([{ amountCkb: 50, from: now - 400 * 24 * H, to: now - 72 * H }], now);
  assert.ok(Math.abs(after.conviction - peak / 2) < 1e-6, `${after.conviction} vs ${peak / 2}`);
  assert.equal(after.stake, 0);
});

test("renewal overlap does not double-count beyond the overlap", () => {
  // Same backing renewed: two holds overlapping for 1 minute.
  const one = convictionAt([{ amountCkb: 10, from: now - 96 * H, to: null }], now).conviction;
  const renewed = convictionAt([
    { amountCkb: 10, from: now - 96 * H, to: now - 48 * H + 60_000 },
    { amountCkb: 10, from: now - 48 * H, to: null },
  ], now).conviction;
  assert.ok(renewed >= one && renewed - one < 0.01, `${renewed} vs ${one}`);
});

test("bigger asks need more support; asks over beta can never pass", () => {
  assert.ok(requiredStakeCkb(50_000) > requiredStakeCkb(10_000));
  assert.equal(thresholdFor(200_000), Infinity);
});

test("eta: reachable only if stake exceeds required stake", () => {
  const th = thresholdFor(40_000);
  const req = requiredStakeCkb(40_000);
  assert.equal(etaToThreshold(0, req * 0.9, th), null);
  const eta = etaToThreshold(0, req * 2, th)!;
  // Twice the required stake crosses in exactly one half-life (3 days).
  assert.ok(Math.abs(eta - 72 * H) < 1);
});
