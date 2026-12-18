# Quorum

**Back what you believe in. Keep your CKB.**

Quorum is conviction voting for CKB governance, built on the **Fiber Network**. You support a proposal by placing a small, refundable **hold** in your own Fiber channel, instead of locking CKB in the Nervos DAO for about 30 days.

- **Conviction grows** for as long as you keep backing a proposal.
- **Withdrawing is instant and free**: the hold is cancelled and the CKB is back in your channel in milliseconds.
- **No deadline to miss**: a proposal passes when its conviction crosses a threshold.
- **Recorded on chain**: the pass is written to CKB L1, where anyone can check it.

| | |
|---|---|
| **Live demo** | https://quorumfiber.duckdns.org (CKB testnet) |
| **Network** | CKB testnet (Pudge) · Fiber v0.10.1 |
| **Built for** | *Show Me the Use Case: Fiber Network* hackathon, Dec 2026 |
| **Status** | Working end to end on testnet · not audited |

---

## Contents

1. [The problem](#the-problem)
2. [The idea](#the-idea)
3. [Try it (about 7 minutes)](#try-it-about-7-minutes)
4. [Wallets and network details](#wallets-and-network-details)
5. [How it works](#how-it-works)
6. [Why this needs Fiber](#why-this-needs-fiber)
7. [Conviction maths](#conviction-maths)
8. [On-chain records (CKB L1)](#on-chain-records-ckb-l1)
9. [What works and what is mocked](#what-works-and-what-is-mocked)
10. [Architecture and stack](#architecture-and-stack)
11. [Run it locally](#run-it-locally)
12. [Configuration](#configuration)
13. [HTTP API](#http-api)
14. [Deploy](#deploy)
15. [Repository layout](#repository-layout)
16. [Security and risks](#security-and-risks)
17. [Limitations](#limitations)
18. [Roadmap](#roadmap)

---

## The problem

**CKB's own governance regularly fails to reach quorum, and the main reason is a 30-day lockup.**

The **Fiber Desktop v1** funding proposal drew **5,970,865 of the 15,000,000 CKB** it needed, about 40% of quorum ([forum thread](https://talk.nervos.org/t/dis-fiber-desktop-v1-ground-up-rebuild-and-launch-fnn-desktop-app/10317)). Yes and No both count toward quorum, so the proposal wasn't rejected. Not enough people turned out.

It isn't a one-off. Results from the Community Fund DAO's Biweekly Updates #21 and #23:

| Proposal | Outcome |
|---|---|
| Fiber Python SDK | Failed at the Discussion Stage |
| Werra | Failed at the Discussion Stage |
| Vellum | Failed the Voting Stage and resubmitted |
| Fiber-payjoin-kit V2 | Failed at the Discussion Stage |
| CrowdCell | Failed at the Discussion Stage |
| Pocket Node for iOS | Passed with 52.77% Yes |

Why people don't vote:

1. **A ~30-day lock.** Votes count only from CKB deposited in the Nervos DAO. The lock is 180 epochs (about 30 days), and withdrawal is possible only at multiples of 180 epochs (RFC 0023). One vote freezes your capital for a month.
2. **A Web2 account.** Your CKB has to be bound to a Metaforo forum profile.
3. **A whitelist.** A community code review of DAO V1.1 reported a voter whitelist.

## The idea

Replace the lockup with a hold that can only ever be refunded:

1. A proposal is listed.
2. A supporter's Fiber node pays a **hold invoice** to the Quorum hub. The amount is locked inside the supporter's own channel, neither spent nor received.
3. **Conviction** builds over time (amount × time, with decay) while the hold stays open.
4. **Withdrawing** cancels the invoice: a full refund, instantly, with no fee.
5. When conviction crosses the threshold, the proposal **passes** and Quorum writes a permanent record to CKB L1.

---

## Try it (about 7 minutes)

**Requirements:**
- Desktop Chrome, Edge or Brave. A Fiber node runs inside the page, which needs `SharedArrayBuffer` and Web Locks.
- Quorum open in **only one tab**. The node lives in that tab, and a second tab would fight it for the hub connection.

**Steps:**

1. Open https://quorumfiber.duckdns.org and click **Back a proposal**. A Fiber node starts in your browser and connects to the Quorum hub (about 20 s). You install nothing and create no account.
2. **Fund your channel.** It needs about **302 testnet CKB**: a 300 CKB channel plus the fee. Choose one:
   - **Connect wallet** (in the header or the setup card). Use MetaMask, UniSat, OKX or another CKB wallet holding testnet CKB. Fiber builds the funding transaction and your wallet only signs it. When the channel closes, the CKB goes back to that wallet.
   - **No wallet?** Open *"No wallet? Fund this browser node directly"* and click **Get testnet CKB from Quorum**. The testnet sponsor sends 400 CKB to the browser node in under a minute.
3. **Wait 3–6 minutes** while the funding transaction confirms on CKB. The card shows a timer, and you can browse proposals meanwhile.
4. **Back a proposal.** Open one, enter an amount (for example 10 CKB) and click **Back it**. This is a real Fiber hold payment from your browser node. The conviction chart starts climbing and you appear in the supporter list.
5. **Withdraw.** Go to **My backings** and click **Withdraw**. The hold is cancelled and the CKB is back in your channel, typically in under 100 ms.
6. *Optional:* on a proposal page, click **Record a snapshot on CKB**, then **Verify** on the new row. This writes a small cell to CKB L1 and checks it against the chain.

**Tips:**
- To start again from scratch, use an Incognito window. If you use Connect wallet, allow your wallet extension in Incognito.
- If setup stalls, click **Retry** or reload. Your node keys and channel are kept in the browser (localStorage and IndexedDB).

---

## Wallets and network details

| | |
|---|---|
| Network | **CKB testnet (Pudge)**; addresses start with `ckt1…` |
| CKB RPC | `https://testnet.ckb.dev` (built in; nothing to configure) |
| Testnet CKB | https://faucet.nervos.org, or the in-app sponsor |
| Explorer | https://testnet.explorer.nervos.org |
| Amount needed | about 302 CKB for the channel; you get it back when the channel closes |

Wallet support (through CCC, `@ckb-ccc/connector-react`):

| Wallet | Works | Notes |
|---|---|---|
| **MetaMask** | Yes | Recommended. No network import needed: MetaMask only signs, and your CKB address is an Omnilock address derived from your Ethereum account. |
| UniSat, OKX, UTXO Global and other CCC wallets | Yes | Switch the wallet to CKB testnet if it asks. |
| **JoyID** | Not yet | JoyID signs in a popup that reports back to the opener window. Quorum must run cross-origin isolated (COOP/COEP) for the in-browser Fiber node, and that cuts the popup's link to the page. JoyID is hidden until a redirect-based flow exists. |

---

## How it works

```
 Browser tab                                        Quorum server (one VM)
┌───────────────────────────────┐   wss://   ┌────────────────────────────────────┐
│ Next.js app                   │◄──────────►│ Caddy (TLS, WebSocket proxy)       │
│ Fiber node (fiber-js WASM)    │  Fiber p2p │   ├─► fnn hub (Fiber node, v0.10.1) │
│ CCC wallet connector          │            │   ├─► Quorum API (Fastify, SQLite)  │
└──────────────┬────────────────┘            │   └─► Next.js (standalone)          │
               │ signs funding tx            └─────────────────┬──────────────────┘
               ▼                                               ▼
        CKB L1 testnet  ◄──── funding txs, record cells, sponsor grants
```

### 1. Onboarding: a Fiber node in the page

- The app starts `@nervosnetwork/fiber-js` (a WASM build of fnn) in the tab, with the Quorum hub as its bootnode.
- Keys are generated once and kept in `localStorage`. Node state lives in IndexedDB.
- The hub is reached at `/dns4/<host>/tcp/443/wss/p2p/<peerId>`. Caddy forwards WebSocket upgrades on `/` to fnn.

### 2. Funding the channel

- **From a connected wallet (external funding).**
  1. Quorum calls `openChannelWithExternalFunding` on the in-browser node, passing:
     - `funding_lock_script` and `shutdown_script`: both set to the wallet's own lock, so a closed channel pays back to that wallet;
     - the lock's cell deps, resolved by letting the wallet prepare a throwaway transaction;
     - a fee rate high enough for Omnilock witnesses.
  2. Fiber returns the unsigned funding transaction, and the wallet signs it.
  3. Quorum checks that the signed transaction hashes the same as the unsigned one. A wallet may only add witnesses, never change inputs or outputs.
  4. Quorum calls `submitSignedFundingTx`. If anything fails before that, the channel is abandoned (`abandon_channel`).
- **From the browser node's own address** (testnet fallback). The sponsor sends 400 CKB, then the node calls `open_channel` normally.

### 3. Backing a proposal (hold invoice)

- The server asks the hub for an invoice with a random `payment_hash` and **no preimage**.
- The browser node pays it with `send_payment`. The payer sets the expiry, and Quorum uses `final_tlc_expiry_delta` = 11 days.
- The hub sees the payment as an incoming HTLC, and the invoice moves to **Held**.
- No preimage exists anywhere, so the invoice can never be settled, Quorum included. Quorum never calls `settle_invoice`.

### 4. Keeping support alive (renewal and the expiry guard)

If the voter's own outgoing payment (an *offered TLC*) expires, Fiber **force-closes the voter's channel**. Quorum avoids that in three ways:

1. **Expiry under Fiber's cap.** Holds are offered with an **11-day** expiry (Fiber caps it at 14).
2. **Renewal on each visit.** Whenever the backer has Quorum open, any hold older than **24 h** is renewed. The browser pays a new hold, and the server then cancels the old one, so support never drops. Support stays live for about **9 days** after the last visit.
3. **A guard.** The server cancels (refunds) any hold within **36 h** of expiry.

### 5. Withdrawing

`cancel_invoice` on the held invoice. The HTLC is removed and the full amount is back in the voter's channel. Measured: 33 ms in the browser, about 0.5 s on a native node. There is no fee and no L1 transaction.

### 6. Passing and recording

The server polls the hub every 2 s and recomputes conviction. When a proposal crosses its threshold, it writes a **record cell** to CKB L1. Supporters' holds stay theirs: nothing is ever paid out, and they can withdraw whenever they like.

---

## Why this needs Fiber

| Fiber property | Why Quorum depends on it |
|---|---|
| **No minimum payment** (`DEFAULT_MIN_TLC_VALUE = 0`) | Holds can be tiny, so taking part isn't gated by wealth. |
| **Instant, free cancellation** (`cancel_invoice`) | Withdrawing costs nothing. On an L1, every change of mind costs a fee, so support becomes sticky and stops reflecting what people really think. |
| **Hold invoices** (no preimage) | The money is held but can never be taken. Voting is genuinely free, unlike "pay to vote" designs. |
| **Channel reserve** (about 100 CKB per side) | A funded channel shows a real stake without a DAO lockup, and makes Sybil attacks cost something. |
| **WASM node and external funding** | Anyone can join from a browser with the wallet they already have. |

---

## Conviction maths

Continuous conviction voting, in the style of 1Hive and Commons Stack.

- **Accrual.** `dC/dt = S − k·C`, where `S` is the CKB currently held behind the proposal and `k = ln 2 / half-life`. The half-life is **3 days**.
- **Behaviour.**
  - Conviction approaches `S / k` while support is held.
  - After withdrawal, it decays by half every 3 days.
  - A patient small backer beats a large late one. For example, 10 CKB held for 3 days has about 2.6× the conviction of 100 CKB that arrived 2 hours ago.
- **Threshold.** `ρ·E / (β − ask/fund)² / k`, where:
  - `fund` is the fund size (`CONVICTION_FUND_CKB`);
  - `β` is the largest share of the fund one proposal may ask for (`CONVICTION_MAX_RATIO`, 0.2);
  - `ρ` is the threshold weight (`CONVICTION_WEIGHT`);
  - `E` is the electorate (`CONVICTION_ELECTORATE_CKB`).

  Bigger asks need much more conviction, and asks of `β·fund` or more can never pass.
- **No deadline.** A proposal passes whenever it crosses the threshold.

Source: [server/src/conviction.ts](server/src/conviction.ts), mirrored in [web/src/lib/conviction.ts](web/src/lib/conviction.ts) for the live charts. Unit tests: [server/test/conviction.test.ts](server/test/conviction.test.ts).

---

## On-chain records (CKB L1)

Each record is a plain data cell of **74 bytes** (little-endian), about 135 CKB of capacity:

| Offset | Field | Bytes |
|---|---|---|
| 0 | magic `"QRM1"` | 4 |
| 4 | version (1) | 1 |
| 5 | status: 0 = snapshot, 1 = passed | 1 |
| 6 | proposal hash: `ckbHash(canonicalJson(proposal))` | 32 |
| 38 | timestamp (ms) | 8 |
| 46 | conviction (milli-CKB-days) | 8 |
| 54 | threshold (milli-CKB-days) | 8 |
| 62 | stake (shannons) | 8 |
| 70 | supporters | 4 |

- **Passed** records are written automatically.
- **Snapshots** are written on request, at most one per proposal every 10 minutes.
- `GET /api/records/:tx/verify` reads the cell back from chain, decodes it and checks the proposal hash against the proposal's current content. The records do not depend on Quorum's database.

Source: [server/src/records.ts](server/src/records.ts).

---

## What works and what is mocked

| Works on testnet | Mocked or simplified |
|---|---|
| Fiber node in the browser (fiber-js WASM), connected to the hub over `wss://` | Proposals are copies of real CKB Community Fund DAO proposals, seeded by hand, not imported |
| Channel funding from a connected wallet (Fiber external funding) | Testnet only. The **sponsor** gives a new browser wallet 400 testnet CKB, which wouldn't exist in production |
| Hold invoices, live conviction, instant withdrawal | A single hub, run by Quorum |
| 11-day holds, renewal on each visit, expiry guard | A pass is a **signal**: no treasury funds move |
| Automatic L1 record on pass, manual snapshots, on-chain verification | JoyID unsupported (see wallets) |
| Hosted demo with funds monitoring (`/api/health`) | Browser keys in localStorage; fine for testnet, not for real funds |

Verified Fiber behaviours (holds, cancellation, the expiry trap, limits): [phase0/RESULTS.md](phase0/RESULTS.md).

---

## Architecture and stack

| Layer | Tech |
|---|---|
| Fiber hub | `fnn` v0.10.1 (testnet), RPC on 8227, p2p and WebSocket on 8228 |
| Browser Fiber node | `@nervosnetwork/fiber-js` 0.10 (WASM; needs COOP/COEP for SharedArrayBuffer) |
| Server | Node 24 (native TypeScript), Fastify, `node:sqlite` |
| CKB L1 | `@ckb-ccc/core` for records, sponsor grants and balances |
| Wallets | `@ckb-ccc/connector-react`: MetaMask (Omnilock), UniSat, OKX and others |
| Frontend | Next.js 16 (App Router, standalone output), Framer Motion, Geist |
| Hosting | Azure VM (Ubuntu 24.04), Caddy (automatic HTTPS and the wss proxy), systemd, DuckDNS |

---

## Run it locally

**Requirements:**
- Node **24+**.
- A testnet `fnn` v0.10.1 hub node with RPC on `127.0.0.1:8227` and a WebSocket listener on `8228`. [phase0/](phase0/) has the setup scripts and notes; fund the hub's address from the faucet.
- A funded testnet key for the sponsor and for record cells, in `server/.env` as `SPONSOR_KEY=0x…`. The file is git-ignored.

```bash
# 1. hub (in its own folder with config.yml and ckb/key)
FIBER_SECRET_KEY_PASSWORD=… fnn -c config.yml -d .

# 2. server, on port 8787
cd server && npm install && npm start

# 3. web, on port 3000 (/api is proxied to the server)
cd web && npm install && npm run dev
```

Open http://localhost:3000 and follow [Try it](#try-it-about-7-minutes).

- `?wallet=dev` uses a server-side dev voter node (`DEV_VOTER_RPC`, default `127.0.0.1:8237`) instead of the browser wallet.
- `CONVICTION_TIME_SCALE=1000` speeds conviction up for demos.

**Tests:**

```bash
cd server && npm test          # conviction maths and record encoding
node server/test/e2e.mjs       # full live loop against a running hub and server
cd web && npx tsc --noEmit     # type-check
```

---

## Configuration

All server settings are environment variables. Defaults are in [server/src/config.ts](server/src/config.ts).

| Variable | Default | Meaning |
|---|---|---|
| `PORT` | 8787 | API port |
| `DB_PATH` | `quorum.db` | SQLite file |
| `HUB_RPC` | `http://127.0.0.1:8227` | Hub fnn RPC |
| `HUB_PUBLIC_HOST` | — | Public domain. The browser dials `wss://<host>:443` |
| `HUB_WS_ADDR` | local ws multiaddr | Used when `HUB_PUBLIC_HOST` is unset |
| `FIBER_CURRENCY` | `Fibt` | Invoice currency (testnet) |
| `SPONSOR_KEY` | — | Testnet private key: the sponsor, which also pays for record cells |
| `SPONSOR_GRANT_CKB` / `SPONSOR_DAILY_LIMIT` | 400 / 50 | Size of each sponsor grant; most grants per day |
| `SPONSOR_CHANNEL_CKB` | 300 | Channel size the browser opens |
| `HOLD_TLC_EXPIRY_MS` | 11 days | Expiry of each hold payment |
| `HOLD_RENEW_AFTER_MS` | 24 h | Renew holds older than this on a visit |
| `HOLD_CANCEL_MARGIN_MS` | 36 h | Guard: refund this long before expiry |
| `HOLD_INVOICE_EXPIRY_SEC` | 6 h | How long an unpaid invoice stays valid |
| `CONVICTION_HALF_LIFE_DAYS` | 3 | Decay half-life |
| `CONVICTION_FUND_CKB` / `CONVICTION_MAX_RATIO` / `CONVICTION_WEIGHT` / `CONVICTION_ELECTORATE_CKB` | 1,000,000 / 0.2 / 0.0025 / 1,000 | Threshold parameters |
| `CONVICTION_TIME_SCALE` | 1 | Speed up time for demos |
| `HUB_LOW_CKB` / `SPONSOR_LOW_CKB` | 1,000 / 2,000 | Balances below these are flagged in `/api/health` and the logs |
| `POLL_MS` | 2000 | Hub polling interval |

---

## HTTP API

| Method and path | Purpose |
|---|---|
| `GET /api/health` | Hub status plus hub and sponsor balances (`funds.low` lists anything under its limit) |
| `GET /api/config` | Conviction parameters for the frontend |
| `GET /api/hub` | Hub pubkey, wss address, hold expiry, channel size, CKB RPC |
| `GET /api/proposals` · `GET /api/proposals/:id` | Proposals with live conviction |
| `POST /api/proposals` | Create a proposal |
| `POST /api/proposals/:id/back` | Create a hold invoice for `{ amountCkb }` |
| `POST /api/backings/:id/withdraw` | Cancel the hold (refund) |
| `GET /api/voters/:pubkey/backings` | A voter's holds and history |
| `GET /api/voters/:pubkey/renewals` | Holds due for renewal (the browser pays these) |
| `GET /api/proposals/:id/records` · `POST /api/proposals/:id/records` | List records, or write a snapshot |
| `GET /api/records/:tx/verify` | Read a record from chain and verify it |
| `POST /api/hub/reset-peer` | Drop a stale hub session for a reconnecting browser |
| `GET`/`POST /api/testnet/sponsor` | Sponsor status, or a grant to `{ address }` (testnet) |
| `GET /api/dev/voter` · `POST /api/dev/voter/pay` | Dev voter node (local testing) |

---

## Deploy

The live demo runs on one small Azure VM (Ubuntu 24.04, about 1 GB RAM plus 2 GB swap). Details: [deploy/README.md](deploy/README.md).

- `deploy/setup.sh <domain>`, run once as root. It:
  - installs Node 24, Caddy, swap and the `fnn` binary;
  - creates the `quorum` user and the hub key;
  - installs the systemd units (`quorum-hub`, `quorum-server`, `quorum-web`) and the Caddyfile.
- `deploy/deploy.sh user@host <domain>`, run for each release. It:
  - builds the web app and uploads the server and web;
  - writes `/etc/quorum/server.env` on the first deploy, sending the sponsor key over SSH stdin, never on a command line;
  - funds the hub on the first run;
  - restarts the services.
- Caddy terminates TLS and sends WebSocket upgrades on `/` to the hub. Everything else goes to Next.js, which proxies `/api` to the server.

---

## Repository layout

| Path | What |
|---|---|
| `web/src/lib/browserWallet.ts` | In-browser Fiber node: hub connection, channel funding (sponsor or external wallet), hold payments |
| `web/src/components/ConnectWallet.tsx` | CCC wallet connector; hands the signer to the funding step |
| `web/src/components/` | Proposal page, live conviction chart, backings, records, setup card |
| `web/src/app/` | Landing, proposals, proposal page, My backings, How it works |
| `server/src/holds.ts` | Hold lifecycle: back, renew, withdraw, expiry guard |
| `server/src/conviction.ts` | Conviction and threshold maths |
| `server/src/records.ts` | L1 record cell: encode, write, verify |
| `server/src/sponsor.ts` | Testnet sponsor and funds monitoring |
| `server/src/fiber.ts` | Hub RPC client |
| `server/src/seed.ts` | Seeded proposals (copies of real DAO proposals) |
| `deploy/` | Server setup, deploy script, Caddy and systemd files |
| `phase0/` | Go/no-go scripts and [RESULTS.md](phase0/RESULTS.md): every Fiber behaviour we verified |
| `docs/` | Demo script and submission notes |

---

## Security and risks

- **Funds can only be refunded.** A hold invoice has no preimage, and the server never calls `settle_invoice`.
- **Expiry risk.** An offered TLC that expires force-closes the voter's channel. The 11-day expiry, daily renewal and the 36 h guard prevent this.
- **Self-custody funding.** With Connect wallet, the user's wallet signs the funding transaction. Quorum refuses any transaction whose structure the wallet changed. The channel's shutdown script is the wallet's lock, so closing pays back to the wallet.
- **Testnet shortcuts.**
  - Browser node keys sit in localStorage.
  - The sponsor and hub keys sit on the server: `server.env` and `hub.env` with mode 600, never in git.
  - The sponsor has a daily limit.
- **Not audited.** Don't use with real funds.
- **Regulation.** Quorum never takes custody and never settles payments. Any mainnet or real-money deployment would need legal review (custody, payments, money transmission) for each jurisdiction.

## Limitations

- **Capital-weighted.** Time softens plutocracy but doesn't remove it. A personhood signal is on the roadmap.
- **Sybil cost** is roughly the channel reserve (about 100 CKB). The hub controls who gets channels, which is the lever to tighten it.
- **Signal only.** Quorum's results count only if the DAO chooses to treat them as binding.
- **One hub.** If it goes down, Quorum stops, though funds stay safe in channels.
- **Testnet only.**

## Roadmap

1. Run Quorum alongside live CKB Community Fund DAO proposals as an unofficial signal, and share results with the stewards.
2. Import live DAO proposals automatically.
3. Multiple hubs, or voters' own Fiber nodes.
4. Stablecoin (RUSD) holds, so support isn't exposed to CKB price swings.
5. JoyID through a redirect flow, plus mobile.
6. Consume record cells to get their capacity back, and add a personhood or Sybil signal.
7. Security audit, then mainnet.
