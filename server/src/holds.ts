// The hold lifecycle. Quorum's hub issues hold invoices whose payment hash has no known
// preimage, so a held payment can only ever be cancelled (refunded), never settled.
//
//   back      -> new hold invoice (open) -> voter pays -> held: conviction accrues
//   withdraw  -> cancel_invoice on every live hold -> instant refund
//   renew     -> after renewAfterMs, open a second hold; once the voter pays it,
//                cancel the old one. Stake never drops, the TLC never nears expiry.
//   guard     -> any hold within cancelMarginMs of TLC expiry is cancelled, renewed
//                or not, so the voter's node never force-closes its channel.
import crypto from "node:crypto";
import { config } from "./config.ts";
import { q, type Backing, type Hold } from "./db.ts";
import { rpc, hex, ckbToShannons, isRemovedTlc, type Channel, type InvoiceStatus } from "./fiber.ts";

const HUB = config.hubRpc;
const now = () => Date.now();

export async function back(proposalId: number, amountCkb: number) {
  if (!q.proposal(proposalId)) throw new UserError("no such proposal");
  if (!(amountCkb > 0)) throw new UserError("amount must be positive");
  const backingId = q.insertBacking(proposalId, amountCkb, now());
  const hold = await openHold(q.backing(backingId)!);
  return { backingId, ...hold };
}

async function openHold(b: Backing) {
  // Random hash, preimage never generated: this hold is unsettleable by construction.
  const paymentHash = "0x" + crypto.randomBytes(32).toString("hex");
  const res = await rpc(HUB, "new_invoice", {
    amount: hex(ckbToShannons(b.amount_ckb)),
    currency: config.currency,
    description: `Quorum: back proposal #${b.proposal_id}`,
    payment_hash: paymentHash,
    hash_algorithm: "sha256",
    expiry: hex(config.hold.invoiceExpirySec),
    // Ask payers for this TLC expiry. Payers may still choose their own; the guard reads the real one.
    final_expiry_delta: hex(config.hold.tlcExpiryMs),
  });
  q.insertHold({ payment_hash: paymentHash, backing_id: b.id, invoice: res.invoice_address, created_at: now() });
  return { paymentHash, invoice: res.invoice_address as string, tlcExpiryMs: config.hold.tlcExpiryMs };
}

export async function withdraw(backingId: number) {
  const b = q.backing(backingId);
  if (!b) throw new UserError("no such backing");
  if (b.state !== "held" && b.state !== "awaiting_payment") throw new UserError(`backing is ${b.state}`);
  for (const h of q.holdsFor(backingId)) {
    if (h.state === "open" || h.state === "held") await cancelHold(h, "withdraw");
  }
  q.setBacking(backingId, "withdrawn", now());
}

async function cancelHold(h: Hold, reason: string) {
  try {
    await rpc(HUB, "cancel_invoice", { payment_hash: h.payment_hash });
  } catch (e) {
    // Already cancelled or expired on the node is fine; anything else is surfaced.
    const status = await invoiceStatus(h.payment_hash).catch(() => null);
    if (status !== "Cancelled" && status !== "Expired") throw e;
  }
  q.endHold(h.payment_hash, h.state === "held" ? "cancelled" : "abandoned", reason, now());
}

async function invoiceStatus(paymentHash: string): Promise<InvoiceStatus> {
  return (await rpc(HUB, "get_invoice", { payment_hash: paymentHash })).status;
}

/** Find the hub channel carrying this hold's TLC: tells us who paid and when it expires. */
async function findTlc(paymentHash: string) {
  const { channels } = await rpc<{ channels: Channel[] }>(HUB, "list_channels", {});
  for (const ch of channels) {
    const tlc = ch.pending_tlcs.find((t) => t.payment_hash === paymentHash && !isRemovedTlc(t));
    if (tlc) return { pubkey: ch.pubkey, expiry: Number(BigInt(tlc.expiry)) };
  }
  return null;
}

/** One pass over every live hold. Called on a timer. */
export async function tick() {
  for (const h of q.liveHolds()) {
    try {
      if (h.state === "open") await tickOpen(h);
      else await tickHeld(h);
    } catch (e) {
      console.error(`hold ${h.payment_hash.slice(0, 10)}: ${(e as Error).message}`);
    }
  }
}

async function tickOpen(h: Hold) {
  const b = q.backing(h.backing_id)!;
  const status = await invoiceStatus(h.payment_hash);
  if (status === "Received") {
    const tlc = await findTlc(h.payment_hash);
    if (b.voter_pubkey && tlc && tlc.pubkey !== b.voter_pubkey) {
      // A renewal must come from the same voter.
      await cancelHold(h, "wrong_payer");
      return;
    }
    q.markHeld(h.payment_hash, now(), tlc?.expiry ?? null);
    if (tlc) q.setBackingVoter(b.id, tlc.pubkey);
    q.setBacking(b.id, "held");
    // A renewal is now in place: release the older hold(s).
    for (const old of q.holdsFor(b.id)) {
      if (old.state === "held" && old.payment_hash !== h.payment_hash) await cancelHold(old, "renewed");
    }
    return;
  }
  if (status === "Cancelled" || status === "Expired" || now() - h.created_at > config.hold.invoiceExpirySec * 1000) {
    await cancelHold(h, "unpaid");
    const stillHeld = q.holdsFor(b.id).some((x) => x.state === "held");
    if (!stillHeld && b.state === "awaiting_payment") q.setBacking(b.id, "failed", now());
  }
}

async function tickHeld(h: Hold) {
  const b = q.backing(h.backing_id)!;
  const t = now();
  const expiry = h.tlc_expiry ?? h.held_at! + config.hold.tlcExpiryMs;
  if (expiry - t <= config.hold.cancelMarginMs) {
    await cancelHold(h, "expiry_guard");
    const live = q.holdsFor(b.id).some((x) => x.state === "held");
    if (!live) {
      // The voter never paid the renewal. Refund and let conviction decay.
      for (const x of q.holdsFor(b.id)) if (x.state === "open") await cancelHold(x, "unpaid");
      q.setBacking(b.id, "lapsed", t);
    }
    return;
  }
  const renewalPending = q.holdsFor(b.id).some((x) => x.state === "open");
  if (!renewalPending && t - h.held_at! >= config.hold.renewAfterMs) await openHold(b);
}

/** Open renewal invoices a voter's client should pay. */
export function pendingForVoter(pubkey: string) {
  return q.backingsByVoter(pubkey)
    .filter((b) => b.state === "held")
    .flatMap((b) => q.holdsFor(b.id).filter((h) => h.state === "open")
      .map((h) => ({ backingId: b.id, proposalId: b.proposal_id, amountCkb: b.amount_ckb,
                     paymentHash: h.payment_hash, invoice: h.invoice, tlcExpiryMs: config.hold.tlcExpiryMs })));
}

export class UserError extends Error {}
