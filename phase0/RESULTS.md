# Phase 0 — GO

Run 16 Dec 2026 on CKB testnet, `fnn` v0.10.1 (Windows), two local nodes:
hub (RPC 8227) issues hold invoices, voter (RPC 8237) pays them over a direct
private 1,000 CKB channel. Script: `phase0.mjs`. Raw output: `phase0-run.log`.

## Result

| Cycle | Amount | Held? | `cancel_invoice` on `Received` | Voter payment | Refund |
|---|---|---|---|---|---|
| 1 | 10 CKB | yes | `Cancelled` | `Failed (InvoiceCancelled)` in 529 ms | exact, delta 0 |
| 2 (renew, same channel) | 0.5 CKB | yes | `Cancelled` | `Failed` in 522 ms | exact, delta 0 |
| 3 (minimum) | 1 shannon | yes | `Cancelled` | `Failed` in 517 ms | exact, delta 0 |

Channel opened and reached `ChannelReady` in about 50 s.

## Open questions from the brief, answered

1. **Does `cancel_invoice` refund a held TLC?** Yes. The RPC docs say only
   `Open` invoices can be cancelled, but in v0.10.1 cancelling a `Received`
   (held) invoice works and refunds the payer in about half a second. No fee.
3. **Does a hold reduce usable capacity?** Yes, while it is held: it moves from
   `local_balance` accounting into `offered_tlc_balance` (local stays 900,
   offered 10). It is released on cancel.
4. **Cancel and re-open on the same channel?** Yes, three cycles back to back.
5. **Practical minimum?** 1 shannon (1e-8 CKB) works.

Still open: question 2 (can the browser WASM node pay hold invoices?).

## Findings that change the design

- **The voter is the TLC offerer.** The held TLC is outbound on the voter's side,
  so the force-close-on-expired-offered-TLC risk (brief §8) lands on the voter.
  The brief's mitigation 3 ("hub offers the hold") isn't possible if the
  voter's own money is what's held. Auto-renewal **must** run before expiry.
  The hub cancels and the voter re-pays.
- **Expiry window:** `final_expiry_delta` minimum is 16 h and maximum is 14 days.
  Use about 72 h, and renew at 48 h.
- **Removed TLCs stay in `pending_tlcs`** with status `RemoveAckConfirmed`.
  Ignore those when reading channel state. Use `offered_tlc_balance` as the
  source of truth.
- `send_payment` returns `Created`; the payer sees `Inflight` while held.
  Conviction start time = when the hub sees `Received`.

## Expiry test (`expiry-test.mjs`, `expiry-test.log`)

- **Invoice `expiry` does not release a held TLC.** A held invoice with 60 s
  expiry stayed `Received` / payment `Inflight` for 150 s. `cancel_invoice`
  after that still refunded it. Invoice expiry only gates *new* payments.
- **The payer, not the invoice, sets the TLC expiry.** With
  `final_expiry_delta` = 72 h on the invoice and no override in `send_payment`,
  the TLC expiry was **240 h (10 days)**. The voter client must pass
  `final_tlc_expiry_delta` / `tlc_expiry_limit` explicitly to keep holds short,
  and the hub must renew or cancel well inside whatever expiry it observes on the
  TLC. The hub reads the actual expiry from its channel's `pending_tlcs`.
- **Holds need no preimage.** The test used a random `payment_hash` with no
  known preimage. The hold works, and nobody, including the hub, *can* ever
  settle it. Quorum can't take the money, and that's provable, not just promised.

## Onboarding test (`onboard-test.mjs`, `onboard-test.log`)

Can a voter with **zero on-chain CKB** get a channel if the hub pays for it?
**No.** In v0.10.1 the acceptor must fund at least its own reserve:
`accept_channel` with `funding_amount: 0` fails with
"The funding amount (0) should be greater than or equal to 10000000000"
(100 CKB, `reserved_capacity` in `channel.rs`).

Gotcha: `accept_channel` removes the pending request **before** validating
it, so one failed accept consumes the request. Later calls get
"No channel with temp id". Get the parameters right the first time.

Consequence: every voter needs at least ~100 CKB on L1 plus fees, whichever side opens the channel.
That is the brief's Sybil cost, now confirmed at runtime. Testnet onboarding:
the browser wallet generates a key, a server-side **testnet sponsor** sends it
CKB on L1, and the browser node opens its own channel to the hub (auto-accepted).

## Browser wallet (WASM, `@nervosnetwork/fiber-js` 0.10.1) — verified 16 Dec in Chrome

Open question 2 is answered: **yes, a browser Fiber node can pay a hold invoice.**
Full UI loop on testnet: sponsor sends L1 CKB → browser node opens a 300 CKB
channel to the hub → Back 10 CKB (held, TLC expiry 92 h) → Withdraw → refunded
in 33 ms, no fee.

Gotchas found on the way, all handled in `web/src/lib/browserWallet.ts`:
- **Cross-origin isolation is required** (`SharedArrayBuffer`): COOP `same-origin` + COEP `require-corp`.
- **The default config is parsed with the YAML `failsafe` schema**: set values as strings (`"false"`), not booleans.
- **One node per key.** React StrictMode runs effects twice, which started two nodes with the same key in one tab;
  a second tab does the same. They kick each other off the hub. Fixed by a page-level singleton plus a Web Lock.
- **The hub keeps a reloaded tab's dead session** and ignores the new dial. The wallet asks the server to
  `disconnect_peer` its pubkey, then dials.
- **Right after (re)start the node's own channel isn't routable** for a while ("no path found" / "outbound
  liquidity 0"). The wallet only reports ready once a dry-run payment to the hub routes.
- **`tlc_expiry_limit` needs headroom above the final expiry delta.** Fiber adds a random expiry reserve; with
  limit == delta (72 h) no route fits. Limit = delta + 24 h gives a ~92 h TLC.
