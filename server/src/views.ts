// Read models the web app consumes.
import { config } from "./config.ts";
import { q, type Proposal } from "./db.ts";
import { convictionAt, etaToThreshold, requiredStakeCkb, thresholdFor } from "./conviction.ts";

export function proposalView(p: Proposal, at = Date.now()) {
  const intervals = q.heldIntervals(p.id).map((r) => ({ amountCkb: r.amount, from: r.from, to: r.to }));
  const { conviction, stake } = convictionAt(intervals, at);
  const threshold = thresholdFor(p.ask_ckb);
  return {
    ...p,
    conviction,
    stakeCkb: stake,
    threshold,
    requiredStakeCkb: requiredStakeCkb(p.ask_ckb),
    progress: Number.isFinite(threshold) ? Math.min(1, conviction / threshold) : 0,
    etaMs: p.passed_at ? 0 : etaToThreshold(conviction, stake, threshold),
    supporters: q.backingsFor(p.id).filter((b) => b.state === "held").length,
  };
}

export function proposalDetail(p: Proposal, at = Date.now()) {
  const byBacking = new Map<number, { amountCkb: number; from: number; to: number | null }[]>();
  for (const r of q.heldIntervals(p.id)) {
    const list = byBacking.get(r.backing_id) ?? [];
    list.push({ amountCkb: r.amount, from: r.from, to: r.to });
    byBacking.set(r.backing_id, list);
  }
  const backings = q.backingsFor(p.id).map((b) => {
    const ivs = byBacking.get(b.id) ?? [];
    const holds = q.holdsFor(b.id);
    const firstHeld = ivs.length ? Math.min(...ivs.map((i) => i.from)) : null;
    const current = holds.find((h) => h.state === "held");
    return {
      id: b.id,
      voterPubkey: b.voter_pubkey,
      amountCkb: b.amount_ckb,
      state: b.state,
      heldSince: firstHeld,
      heldMs: firstHeld ? (b.ended_at ?? at) - firstHeld : 0,
      conviction: convictionAt(ivs, at).conviction,
      renewsAt: current ? current.held_at! + config.hold.renewAfterMs : null,
      // Without a renewal, the expiry guard ends this backing (refunding it) at this time.
      activeUntil: current?.tlc_expiry ? current.tlc_expiry - config.hold.cancelMarginMs : null,
      renewalPending: holds.some((h) => h.state === "open") && b.state === "held",
      holds: holds.map((h) => ({ paymentHash: h.payment_hash, state: h.state, heldAt: h.held_at,
                                 endedAt: h.ended_at, endReason: h.end_reason, tlcExpiry: h.tlc_expiry })),
    };
  });
  return { ...proposalView(p, at), backings };
}

export function publicConfig() {
  const { conviction, hold } = config;
  return { conviction, hold: { renewAfterMs: hold.renewAfterMs, tlcExpiryMs: hold.tlcExpiryMs, cancelMarginMs: hold.cancelMarginMs } };
}
