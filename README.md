# Quorum

**Back a CKB proposal without locking your CKB for 30 days.**

Quorum is a governance app for the CKB Community Fund DAO. To support a proposal, you open a small, refundable **hold** over the Fiber Network. Your money stays in your own channel. It is never spent and never received by anyone. Your support (*conviction*) grows the longer you keep backing the proposal. Withdrawing cancels the hold and refunds you in under a second. When a proposal's conviction crosses a threshold that scales with how much it asks for, it passes. A record of that is written to CKB L1.

Built for the *Show Me the Use Case: Fiber Network* hackathon (Dec 2026). Runs on **CKB testnet**.

**Live demo: https://quorumfiber.duckdns.org**

## Try it (about 7 minutes)

Use a recent desktop Chrome, Edge or Brave. A Fiber node runs in the page, so it needs a browser
with SharedArrayBuffer and Web Locks.

1. Open the site and click **Back a proposal**. A Fiber node starts in your browser and creates a testnet wallet; nothing to install.
2. Click **Get testnet CKB from Quorum**. A testnet sponsor sends your wallet 400 CKB (about a minute).
3. Your node opens a channel to the Quorum hub. The funding transaction needs confirmations, so this takes **3–6 minutes**; the card shows a timer.
4. Pick a proposal, enter an amount and click **Back it**. The conviction bar starts climbing and you appear in the supporter list.
5. Click **Withdraw**. The hold is cancelled and the CKB is back in your channel, typically in under 100 ms.

Keep Quorum in one tab only: the wallet lives in that tab.

---

## Why

To vote in the CKB Community Fund DAO today, you must lock CKB in Nervos DAO. That lock lasts 180 epochs (about 30 days) and can only be released at multiples of 180 epochs. Proposals stall because voting costs a month of locked capital, not because people vote no. The Fiber Desktop v1 funding proposal reached about 40% of its 15M CKB quorum.

Fiber removes that cost:

- **No minimum hold.** `DEFAULT_MIN_TLC_VALUE = 0`, so participation isn't gated by wealth.
- **Free, instant withdrawal.** `cancel_invoice` on a held invoice. We measured a refund of about 0.5 s on a node and 33 ms in the browser.
- **Money never moves.** Quorum never calls `settle_invoice`. Every path ends with the supporter's funds back.

## How it works

```
supporter (Fiber WASM node in the browser)          Quorum hub (fnn + server)
   │  Back 10 CKB ──── pays hold invoice ─────────────►  invoice HELD (no preimage exists)
   │                                                     conviction accrues: dC/dt = S − kC
   │  on each visit ◄─ new hold, then old one cancelled  (handoff, no gap in support)
   │  Withdraw ◄────── cancel_invoice ─────────────────  full refund, instant
   │                                                     conviction ≥ threshold → PASSED
   ▼                                                        └─► 135 CKB record cell on L1
```

- **Hold invoices.** The hub creates invoices with a `payment_hash` and no preimage. By construction, they can never be settled.
- **Expiry safety.** If the voter's own outgoing payment (an *offered TLC*) expires, Fiber force-closes the voter's channel. Quorum guards against this in three ways:
  1. holds are offered with an 11-day expiry (Fiber's cap is 14 days);
  2. whenever the backer has Quorum open, a hold older than a day is renewed, so support stays live for about 9 days after their last visit;
  3. a guard cancels (refunds) any hold within 36 h of expiry.
- **Conviction.** Continuous conviction voting (1Hive / Commons Stack style). It has a 3-day half-life, and the threshold scales with the size of the ask (`ρ·E / (β − ask/fund)² / k`). A patient small backer can outweigh a large new one.
- **L1 record.** This is a 74-byte cell: `QRM1`, status, a blake2b hash of the canonical proposal JSON, conviction, threshold, stake and supporter count. `GET /api/records/:tx/verify` reads it back from chain and checks the hash.

## What works and what is mocked

| Works on testnet | Mocked or simplified |
|---|---|
| Fiber node in the browser (`@nervosnetwork/fiber-js`), keys in localStorage | The **sponsor** gives each new wallet 400 testnet CKB to fund its 300 CKB channel (testnet only; in production, users bring their own CKB) |
| Hold, live conviction, withdraw with instant refund | Proposals are created in Quorum, not imported from Metaforo or the DAO |
| Renewal handoff on each visit and the expiry guard | Passing is a *signal*; no treasury funds move |
| Automatic L1 record on pass, snapshot records, on-chain verify | Single hub; anyone can create a channel (the channel reserve is the only Sybil cost) |
| Accelerated test: `CONVICTION_TIME_SCALE` | Hub key and sponsor key are on the server |

## Run it locally

Requirements:

- Node 24 or newer (the server runs TypeScript natively)
- `fnn` v0.10.1 hub node on testnet (see [phase0/](phase0/) for setup and findings)

```bash
# server (port 8787). Needs FIBER hub RPC on 8227. SPONSOR_KEY in server/.env (testnet key, git-ignored)
cd server && npm install && npm start
# web (port 3000). /api is proxied to the server
cd web && npm install && npm run dev
```

Open http://localhost:3000:

1. Create a wallet. The sponsor funds it and a channel opens to the hub (3–6 min).
2. Open a proposal and **Back** it.
3. Watch the bar climb.
4. **Withdraw** and see the refund.

Add `?wallet=dev` to use a server-side dev voter node instead of the browser wallet.

Tests: `cd server && npm test`. Full live loop: `node server/test/e2e.mjs`.

## Deploy

The live demo runs on one small Azure VM (Ubuntu 24.04) with Caddy for HTTPS. Browser wallets reach
the hub over `wss://` through Caddy. See [deploy/README.md](deploy/README.md):
`setup.sh` prepares a server once, and `deploy.sh` builds and ships each release.
`GET /api/health` reports the hub's and the sponsor's on-chain balances and flags them when low.

## Repository

| Path | What |
|---|---|
| `deploy/` | Server setup, deploy script, Caddy and service files |
| `phase0/` | Go/no-go scripts and [RESULTS.md](phase0/RESULTS.md): every Fiber behaviour we verified |
| `server/src/holds.ts` | Hold lifecycle: back, renew, withdraw, expiry guard |
| `server/src/conviction.ts` | Conviction and threshold maths |
| `server/src/records.ts` | L1 record cell encode, write, verify |
| `web/src/lib/browserWallet.ts` | Fiber WASM wallet, hub connection, hold payment |
| `web/src/components/` | Proposal page, live conviction chart, backings, records |

## Honest limitations

- **Capital-weighted.** Time softens plutocracy but doesn't remove it. A personhood signal is the roadmap answer.
- **Sybil cost is about 100 CKB of channel reserve.** The hub controls channels, and that is the lever.
- **Signal only.** Adoption needs the DAO to treat Quorum's outcome as binding.
- **Testnet only.** Not audited.
