# Quorum — Project Brief

**Conviction voting for CKB governance, settled over Fiber**

For: Show Me the Use Case — Fiber Network Product Hackathon
Prepared 16 Dec 2026, 02:45 IST. Deadline **18 Dec 2026, 23:59 UTC** (19 Dec, 05:29 IST) — about **3 days 3 hours** remaining.

Everything here is verified from source or sourced with a link. Unverified items marked **[UNVERIFIED]**.

---

## Contents

1. [Headline feasibility finding](#1-headline-feasibility-finding)
2. [The hackathon](#2-the-hackathon)
3. [Sponsors and support](#3-sponsors-and-support)
4. [Rules and judging](#4-rules-and-judging)
5. [Submission requirements, verbatim](#5-submission-requirements-verbatim)
6. [The problem](#6-the-problem)
7. [The project](#7-the-project)
8. [Verified technical constraints](#8-verified-technical-constraints)
9. [Architecture](#9-architecture)
10. [The conviction maths](#10-the-conviction-maths)
11. [Competitive landscape](#11-competitive-landscape)
12. [Stack and setup](#12-stack-and-setup)
13. [Build plan](#13-build-plan)
14. [Risks and honest limitations](#14-risks-and-honest-limitations)
15. [Draft material for Quest 2](#15-draft-material-for-quest-2)
16. [Open questions](#16-open-questions)
17. [Appendix — verification log](#appendix--verification-log)

---

## 1. Headline feasibility finding

**The design has to change from streaming to holding. Do not build a per-second payment stream.**

I described this to you as "drip a tiny payment every second." Checking the source says don't:

| Finding | Source | Consequence |
|---|---|---|
| `MAX_TLC_NUMBER_IN_FLIGHT = 125` | `fiber/channel.rs:385` | Only 125 payments can be in flight per channel at once |
| `DEFAULT_MIN_TLC_VALUE = 0`, `DEFAULT_TLC_MIN_VALUE = 0` | `fiber/channel.rs:384`, `fiber/config.rs:61` | **No minimum payment size.** Arbitrarily small amounts are fine |
| `MAX_PAYMENT_TLC_EXPIRY_LIMIT` = 2 weeks | `fiber/config.rs:58` | A held payment cannot last longer than 14 days |
| Expired **offered** TLC force-closes the channel | `fiber/channel.rs` | A voter's own channel self-destructs if a hold runs to expiry |
| `DEFAULT_TLC_FEE_PROPORTIONAL_MILLIONTHS = 1000` | `fiber/config.rs:65` | 0.1% fee on routed payments; direct channel payments are free |

**Streaming is the wrong shape.** Thousands of settled micro-payments means money actually leaves the voter — so voting costs money, which makes it plutocratic and expensive, and it churns TLC slots for no benefit.

**Hold instead.** One hold invoice per supporter per proposal. Conviction accrues from how long the hold stays open. Cancel it and the money comes straight back.

This is strictly better on every axis:

| | Streaming | Holding |
|---|---|---|
| TLCs used | thousands, cycling | **1 per supporter per proposal** |
| Cost to voter | real, money spent | **zero — it returns** |
| Plutocratic? | yes, pay-to-win | capital at risk over time |
| Failure mode | payments stall | auto-refund |

Conviction voting was always meant to measure *commitment over time*, not spending. A held bond measures exactly that. The stream was a worse implementation of the same idea.

---

## 2. The hackathon

| Field | Value |
|---|---|
| Name | Show Me the Use Case: Fiber Network Product Hackathon |
| Organiser | Nervos Community Catalyst |
| Platform | CKBoost — https://ckboost.netlify.app |
| Campaign | https://ckboost.netlify.app/campaign/0x279c0e333974713deec12ddb210bb787ae07ae54b884cbc141d26fe9f03ca450 |
| Prize pool | $20,000 |
| Window | 4 – 18 December 2026 |
| **Submissions close** | **18 Dec 2026, 23:59 UTC** |
| All dates | UTC |
| AI allowance | Up to $20 on successful submissions |
| Contact | neon@nervos.community |

**Prizes:** 1st $6,500 · 2nd $4,000 · 3rd $3,000 · 4th $2,000 · 5th $1,000 · 5 × commendation $500 · Best Team $1,000.

Payout reportedly in CKB, no KYC (organiser confirmation 7 Dec, recorded in another entrant's repo). **[UNVERIFIED — confirm in Telegram.]**

As of 15 Dec: 175 completions, essentially all on registration. Quests 2 and 3 showed 0.

---

## 3. Sponsors and support

- **Organiser:** Nervos Community Catalyst
- **Supported by:** Common Knowledge Base Association — CKB Devrel, CKB, Fiber teams
- **Business advisory partner: BlockDev**, with **Markus Liman** (CEO, BRI Venture) and **Alvin Evander** (VP, MDI Venture)
- **Technical support:** Fiber DevRel
- **Main channel:** "Build on CKB" Telegram

Prizewinners get a post-hackathon session with the VC advisors. **The written business answers carry real weight.**

> **Note for this project specifically:** the organisers *are* the CKB ecosystem. Quorum solves their own documented governance pain. That is unusually strong positioning on "relevance to Fiber Network and CKB" and "practical usefulness" — two of the nine criteria.

---

## 4. Rules and judging

### Rules (verbatim)

1. Individuals and teams may enter.
2. **Only new projects. No pre-existing or repurposed work.**
3. **Projects must be viable user-facing products. Infrastructure-focused projects are not eligible.**
4. Code may be private but must reach the judges.
5. Plagiarism = disqualification.
6. All submissions via CKBoost.
7. No deadline extensions.

Plus: **functional demos required**, and you must **state what works and what is mocked**.

> ⚠️ Rule 3 is the live risk here. A voting system reads as infrastructure. See [§14](#14-risks-and-honest-limitations).

### Judging criteria (all nine)

Functional completeness · user flow and experience · **relevance to Fiber Network and CKB** · technical soundness · user friendliness · market viability · documentation quality · **practical usefulness** · potential for further development.

Only three or four concern code. Budget time accordingly.

### Suggested areas

Cross-border payments · merchant checkout · gaming · social/community payments · metered services. **Quorum fits none directly** — closest is "social or community payments." They're explicitly inspiration only and everything is judged together, but frame the novelty yourself.

### Organiser infrastructure notes

- **No shared public LSP.** Run your own Fiber service.
- **Hosted interface + video demo is sufficient.**
- Testnet CKB: https://faucet.nervos.org

---

## 5. Submission requirements, verbatim

### Quest 1 — Registration (100 pts)

Telegram handle; email address. Both include team members'.

### Quest 2 — Share your project details (1,000 pts)

**Fill in all fields.** Warning: *"Do not submit unedited AI generated content."*

| # | Subtask | Type | Question |
|---|---|---|---|
| 1 | Team update | social | Members and changes since registration; what each contributes. Single-person: "N/A" (they advise finding a teammate). |
| 2 | Team name | social | Or "N/A". |
| 3 | Project overview | social | What you're building, who for, what users can do. |
| 4 | Problem or pain point | content | The real problem; how painful, frequent, costly; how people cope today. |
| 5 | Value proposition | content | One or two sentences, benefit not features. |
| 6 | Target audience | content | Specific people, their needs, **and who is not your user**. |
| 7 | Market research and size | content | Research done; **TAM, SAM, SOM** with assumptions. |
| 8 | Competition and differentiation | content | Alternatives, why now, what makes it hard to copy. |
| 9 | Product-market fit | content | Evidence of adoption and retention **beyond temporary incentives**. |
| 10 | Validation and traction | content | Real-world testing during the hackathon. |
| 11 | UX, onboarding, go-to-market | content | Discovery, onboarding, acquisition. |
| 12 | Revenue model | content | Revenue, costs, margins, **CAC, reliance on token incentives**. |
| 13 | Fiber use and system design | technical | How it uses Fiber and why; main flow. |
| 14 | Technical implementation and roadmap | technical | Stack, SDKs, **what works / mocked / next**. |
| 15 | Security, regulation, key risks | content | Risks, jurisdictions, where you need expert advice. |

### Quest 3 — Project submission (1,000 pts)

**External links only — no direct image or video attachments.**

| # | Subtask | Question |
|---|---|---|
| 1 | Project pitch | 2–3 sentences: what, who for, why they'd use it. |
| 2 | Demo video | Link. **One complete user journey**, showing where Fiber is used. **Call out mocked steps.** |
| 3 | Hosted demo + instructions | Link plus how judges test it. |
| 4 | What works / what's next | Today's capability, mocked parts, next steps, changes since Quest 2. |

---

## 6. The problem

**CKB's own governance cannot reach quorum, and the reason is a 30-day lockup.**

### The evidence

A live, named failure — the **Fiber Desktop v1** funding proposal:

> *"Current turnout: 5,970,865 / 15,000,000 CKB (~40% of quorum). We still need ~9M CKB in participation for the vote to count."*
> — talk.nervos.org/t/dis-fiber-desktop-v1-ground-up-rebuild-and-launch-fnn-desktop-app/10317

A proposal to fund a **Fiber desktop app** could not gather enough voters. Note: *"Yes and No both count toward quorum."* It wasn't rejected. Nobody turned up.

This is chronic, not a one-off:

| Proposal | Outcome | Source |
|---|---|---|
| Fiber Python SDK | Failed Discussion Stage | Biweekly Update #21 |
| Werra (with Like Audit) | Failed Discussion Stage | #21 |
| Vellum | Failed Voting Stage, resubmitted | #21 |
| Fiber-payjoin-kit V2 | Failed Discussion Stage | #23 |
| CrowdCell | Failed Discussion Stage | #23 |
| Pocket Node for iOS | Passed with 52.77% Yes | #23 |

### Why nobody votes

> *"To vote: CKB must be in Nervos DAO and bound to your Metaforo account. Unlocked CKB does not count."*

Three barriers stacked:

1. **A 30-day minimum lockup.** I verified this from RFC 0023: the Nervos DAO lock is **180 epochs** (~30 days at 4h/epoch), and withdrawal is only possible at **multiples** of 180 epochs. Miss the window and you wait another cycle. Casting one vote freezes your capital for a month.
2. **A Web2 account.** Your CKB must be bound to Metaforo, a third-party forum.
3. **A whitelist.** From a community code review of DAO V1.1: *"contains a voter whitelist mechanism that the steward team promised to remove but has not. Anyone not in that list is blocked from voting, no matter how much CKB they have staked in Nervos DAO."* The same review notes CKB uses CKB-weighted voting with agreement and quorum thresholds, so excluding high-weight voters changes outcomes.

### Someone already tried and failed

> *"I tried making an on-chain voting system out of iCKB. It doesn't work (unless we wrap iCKB xUDT). Hence the UDT-less voting proposal."*
> — phroi, Pre-RFC: Activating the Nervos DAO Treasury

The ecosystem knows. Nobody has fixed it.

### Why it matters beyond CKB

Low governance participation is universal — academic studies and on-chain data consistently show participation below 10% of token holders for major proposals. Token voting's three core problems are participation, whales and incentives. **CKB's version is worse because the cost of voting is explicitly a 30-day lockup.**

---

## 7. The project

### One-liner

**Back a proposal by putting money behind it, not by locking it away. Support builds the longer you hold. Change your mind and it comes straight back.**

### Pitch (Quest 3.1)

> Quorum is a governance app for CKB where you support a proposal by opening a small refundable hold over Fiber instead of locking CKB in Nervos DAO for 30 days. Your conviction grows the longer you keep backing it, and withdrawing is instant and free — so support accumulates over days instead of dying at a deadline. It's built for the CKB Community Fund DAO, where a proposal to fund a Fiber desktop app recently stalled at 40% of quorum, not because people voted no, but because voting costs a month of locked capital.

### How it works

1. A proposal is listed.
2. A supporter opens a **hold** over Fiber — a small amount, locked in their channel, neither spent nor received.
3. **Conviction accrues** as `amount × time held`. The bar climbs while the hold stays open.
4. Withdrawing support is `cancel_invoice` — instant, free, full refund.
5. A proposal passes when accumulated conviction crosses a threshold. **No deadline to miss.**

### Why this is only possible on Fiber

- **No minimum payment.** Verified: `DEFAULT_MIN_TLC_VALUE = 0`. Holds can be tiny, so participation isn't gated by wealth.
- **Free and instant withdrawal.** On an L1, cancelling support costs a transaction fee, so people wouldn't bother and conviction would be sticky and fake.
- **Money is never spent.** It's held in a channel, so voting is genuinely free — unlike every "pay to vote" design.
- **Channel capital is already proven stake.** Verified: every Fiber channel locks ~100 CKB of reserve per side. A voter with a funded channel has demonstrated skin in the game **without a DAO lockup**.

### Audience (Quest 2.6)

**Primary:** CKB Community Fund DAO participants — proposers who can't reach quorum, and CKB holders shut out by the lockup, the Metaforo binding or the whitelist.

**Secondary:** any small DAO whose quorum fails for the same reason.

**Explicitly NOT for:** large token DAOs with established delegate systems; anyone wanting binding on-chain execution (Quorum signals conviction, it doesn't execute treasury transactions); governance needing one-person-one-vote — this is capital-weighted and that's a deliberate, stated choice.

---

## 8. Verified technical constraints

**Verified 15–16 Dec 2026 from source.** Cloned `nervosnetwork/fiber` and `nervosnetwork/rfcs`; measured capacities with `@ckb-ccc/core` v1.25.

### The constants that shape Quorum

```rust
// crates/fiber-lib/src/fiber/channel.rs
pub const MAX_TLC_NUMBER_IN_FLIGHT: u64 = 125;   // line 385
pub const DEFAULT_MIN_TLC_VALUE: u128 = 0;       // line 384

// crates/fiber-lib/src/fiber/config.rs
pub const DEFAULT_TLC_MIN_VALUE: u128 = 0;                    // line 61
pub const DEFAULT_TLC_FEE_PROPORTIONAL_MILLIONTHS: u128 = 1000; // line 65 — 0.1%
pub const DEFAULT_TLC_EXPIRY_DELTA: u64 = 4 * 60 * 60 * 1000;  // 4 hours
pub const MAX_PAYMENT_TLC_EXPIRY_LIMIT: u64 = 14*24*60*60*1000; // 2 weeks
pub const DEFAULT_MIN_SHUTDOWN_FEE: u64 = CKB_SHANNONS;        // 1 CKB
const MIN_OCCUPIED_CAPACITY: u64 = 99 * CKB_SHANNONS;          // 99 CKB
pub const DEFAULT_AUTO_ACCEPT_CHANNEL_CKB_FUNDING_AMOUNT: u64 =
    MIN_OCCUPIED_CAPACITY + DEFAULT_MIN_SHUTDOWN_FEE;          // 100 CKB
```

**Reading these for Quorum:**

- **125 concurrent holds per channel** → a voter can back at most 125 proposals at once from one channel. Never a real constraint.
- **Zero minimum value** → holds can be fractions of a CKB. Participation isn't wealth-gated.
- **2-week hold ceiling** → conviction caps at 14 days per hold. Renew to continue. **Design around this, don't fight it.**
- **0.1% routed fee, free direct** → connect voters directly to the proposal hub, not multi-hop.
- **~100 CKB reserve per side** → the one-time cost of being able to vote at all, and your Sybil layer.

### Hold invoice RPC

Verified in `crates/fiber-lib/src/rpc/invoice.rs`:

| Method | Role in Quorum |
|---|---|
| `new_invoice` | Open a hold = start backing a proposal |
| `get_invoice` | Poll hold state for conviction accrual |
| `cancel_invoice` | **Withdraw support — instant, free, full refund** |
| `settle_invoice` | Not used. Quorum never takes anyone's money |

### ⚠️ The expiry trap — critical

Two asymmetric paths in `channel.rs`:

- **Received TLC expires** (hub side): cooperative. `queue_channel_remove_tlc` with `RemoveTlcFail` / `ExpiryTooSoon`. Refund, channel survives. ✅
- **Offered TLC expires** (voter side): **force close.**
  ```rust
  info!("Force closing channel {:?} due to expired offered tlc", ...);
  ShutdownCommand { close_script: None, fee_rate: None, force: true }
  ```
  Fires at `now + epoch_delay_milliseconds` — **before** actual expiry.

**Consequence:** a voter who backs a proposal and forgets about it would have their channel force-closed, losing the channel and sending ~100 CKB of reserve to on-chain settlement. **That would be a catastrophic user experience for a governance app.**

**Mandatory mitigations:**
1. Hold rounds of **48–72 hours**, auto-renewed, never near the 14-day ceiling.
2. An auto-cancel timer firing well before the expiry window opens.
3. Prefer the **hub** offering the hold so force-close risk never lands on a voter.
4. Show "auto-renews in 47h" in the UI.

### Other verified facts

- **No splicing.** Channel RPC is `open_channel`, `accept_channel`, `abandon_channel`, `list_channels`, `shutdown_channel`, `update_channel`, `open_channel_with_external_funding`, `submit_signed_funding_tx`, `get_channel_signing_status`, `submit_channel_signature`. Funds leave only by closing.
- **Cell minimums (measured):** empty 61 CKB · 32-byte hash 93 CKB · hash+timestamp+id 121 CKB · 2 KB data 2,061 CKB. Nervos DAO cell 102 CKB.
- **Nervos DAO:** 180-epoch lock, withdrawal only at multiples, two-phase. Secondary issuance 1.344bn CKB/yr — dilution protection, **not yield, never quote an APY**.
- **RUSD testnet faucet cannot fund a channel.** Price in CKB.
- Fiber versions in use: v0.10.1 (most), v0.11.0-rc1. Browser WASM: `@nervosnetwork/fiber-js`.

---

## 9. Architecture

```
┌──────────────┐                            ┌──────────────────┐
│  Supporter   │                            │  Quorum hub      │
│  (browser    │                            │  (proposal       │
│  WASM node)  │                            │   registry)      │
└──────┬───────┘                            └────────┬─────────┘
       │                                             │
       │ 1. BACK proposal → new_invoice (hold, N CKB)│
       ├────────────────────────────────────────────►│
       │    HELD in channel — not spent, not received│
       │    uses 1 of the 125 in-flight slots        │
       │                                             │
       │ 2. conviction accrues = amount × time held  │
       │    (computed, no payments needed)           │
       │                                             │
       │ 3a. WITHDRAW → cancel_invoice               │
       │◄────────────────────────────────────────────┤
       │     FULL REFUND — instant, free             │
       │                                             │
       │ 3b. auto-renew at 48h → cancel + re-open    │
       │     (never approach the 14-day ceiling)     │
       └──────────────────┬──────────────────────────┘
                          │
                          ▼
              ┌───────────────────────────┐
              │  CKB L1 — proposal cell   │
              │  93 CKB, hash of proposal │
              │  + final conviction score │
              │  permanent record         │
              │  destroy → capacity back  │
              └───────────────────────────┘
```

### Why each layer

| Layer | Job | Why |
|---|---|---|
| Fiber hold | the backing | No minimum (verified 0), instant free withdrawal, money never spent |
| ~100 CKB channel reserve | Sybil cost | Verified. One-time, covers unlimited proposals |
| 125 TLC cap | natural bound | 125 simultaneous backings per channel — never binds in practice |
| L1 cell, 93 CKB | permanent record | Proposal hash + outcome, capacity refunded on destruction |

### State machine

```
PROPOSAL_OPEN
  └─ supporter BACKS   → HOLD_OPEN (conviction accruing)
       ├─ WITHDRAW      → cancel_invoice → REFUNDED, conviction stops
       ├─ AUTO_RENEW    → cancel + re-open at 48h (conviction carries over)
       └─ [backstop] near TLC expiry → force-close risk — MUST NOT REACH
  └─ conviction ≥ threshold → PASSED (write L1 cell)
```

> Every path ends in the supporter's money back. **Quorum never takes anyone's funds. `settle_invoice` is never called.** Say this explicitly — it's the trust argument.

---

## 10. The conviction maths

Standard conviction voting, adapted. Conviction accumulates toward a ceiling and decays when support is withdrawn:

```
conviction(t) = conviction(t-1) × α  +  stake_held
```

Where `α` (decay, e.g. 0.9 per hour) sets how fast support fades after withdrawal. Stake held is the live hold amount.

**The threshold should scale with what's being asked.** A proposal requesting more funds needs more conviction — this is how 1Hive and Commons Stack do it, and it stops small asks being gated like large ones.

**Why the 2-week ceiling doesn't break it.** Conviction is computed by your app from observed hold duration, not stored in the TLC. Renewing a hold every 48 hours carries conviction forward in your own state. The TLC is the proof the money is committed *right now*; your ledger holds the history.

**Concrete worked example for the demo:**

| Supporter | Hold | Duration | Conviction |
|---|---|---|---|
| A | 10 CKB | 72h | high |
| B | 100 CKB | 2h | low |
| C | 10 CKB | 2h | lowest |

The point the demo must land: **B has 10× the money of A but less conviction, because A has been committed for 36× longer.** That's the whole mechanism in one screen, and it's what makes this not plutocracy.

---

## 11. Competitive landscape

24+ hackathon entries found. **Nothing touches governance.** All are consumer payments, metering, escrow or creator tools: StreamHire, PayPerSecond, Pennyread, Pocket Folio, BondStream, Clutch Pot, FiberPay, Fiber PayLink, Keydrop, BagiRata, Arisan, FiberStream Pay, Trickle, MinuteKiosk, Blitz, pay-per-use outlet, Asklane, BeatMe, Handoff, FiberGate, Reune, Fiber Claim Cell, FiberGuard, pay-to-unlock report.

**Differentiation (Quest 2.8):** every other entry moves money one way for a good or service. Quorum's money never moves at all — it's held as proof of commitment and always returns. The nearest neighbours are Asklane (pay only if answered) and BondStream (delivery escrow), and both eventually *transfer* funds. Quorum never does.

**Prior art to cite honestly:**
- **Conviction voting** — Commons Stack / 1Hive. Established mechanism, not your invention. Your contribution is that **continuous, free, reversible commitment was never implementable before payment channels.**
- **Lightning Pool** — proved channel capital can be priced as a financial instrument.
- **Vellum** (talk.nervos.org/t/.../10613) — argues CKB's governance needs a Sybil-resistant signal and that there is no portable on-chain reputation primitive today. Direct support for the problem statement. Note it **failed the DAO Voting Stage**, which is itself evidence of the problem.

---

## 12. Stack and setup

| Layer | Choice | Why |
|---|---|---|
| Supporter node | `@nervosnetwork/fiber-js` WASM | No install. Proven by Arisan and PayPerSecond. Kills setup risk. |
| Hub node | `fnn` v0.10.1 | Version most entrants used |
| CKB interaction | `@ckb-ccc/core` | Cell building, capacity calc. Verified working |
| Frontend | Vite + React + TypeScript | Fast, matches what shipped elsewhere |
| Backend | Node + Fastify + SQLite | Conviction ledger and timers |
| Hosting | Vercel or similar | |

```bash
node --version                                     # 22+
npm install @nervosnetwork/fiber-js @ckb-ccc/core  # both verified installable
# fnn v0.10.1 from github.com/nervosnetwork/fiber/releases
# testnet key in ckb/key (chmod 600); export FIBER_SECRET_KEY_PASSWORD=...
# ./fnn -d hub
# fund at https://faucet.nervos.org
```

**Demo budget (testnet, free):** ~200 CKB per channel (both sides) × 3 demo voters, ~465 CKB for 5 proposal cells, ~100 CKB in holds, ~200 headroom. **Under 1,500 CKB.** One faucet claim covers it several times over.

---

## 13. Build plan

~3 days 3 hours. Ordered by risk.

### Phase 0 — GO/NO-GO. First. 3–4 hours.

```
new_invoice (hold) → pay → confirm HELD
  → cancel_invoice → confirm full refund to payer    ✅ the only path that matters
  → re-open a second hold on the same channel        ✅ renewal works
```

**If `cancel_invoice` doesn't refund cleanly, Quorum does not exist.** No UI until this passes. If it isn't working by tomorrow morning, stop.

### Phase 1 — Core loop

- Proposal list, Back / Withdraw buttons
- Hold opens on Back, cancels on Withdraw
- Conviction ledger with decay, computed server-side from hold durations
- **Auto-renew timer at 48h** — not optional, see the expiry trap

### Phase 2 — The screen that wins it

A proposal page with a **conviction bar climbing in real time**, supporter list showing amount and time held, and each contribution's live state. Put the worked example from §10 on screen: the small-but-patient supporter outweighing the large-but-new one. **That single comparison is the pitch.**

Add a "this would have passed" panel: feed in the real Fiber Desktop numbers (5,970,865 of 15,000,000 CKB) and show how conviction accumulation reaches threshold where a deadline vote died. **That is the most persuasive thing you can put in front of these judges.**

### Phase 3 — Proposal cell (if time)

93 CKB cell with proposal hash and final conviction. Demonstrates CKB L1, not just Fiber. Skip if Phase 2 isn't polished.

### Phase 4 — Submission. Reserve 4+ hours.

Demo video showing **back → conviction climbing → withdraw → instant refund**. The withdrawal is the product; show it. Deploy. Write all 19 answers. Claim the $20 AI allowance.

---

## 14. Risks and honest limitations

### 1. Rule 3 — eligibility ⚠️ *the one that disqualifies*

A voting system sounds like infrastructure.

**Mitigation:** build a governance **app** — proposals you browse, a Back button, a bar that climbs, a wallet view of your backings. Never pitch a "mechanism," "primitive," or "layer." If the demo opens on an RPC call you're infrastructure; if it opens on someone backing a proposal, you're a product.

### 2. The expiry force-close ⚠️ *the one that bites in code*

An expired offered TLC force-closes the supporter's channel (§8). Catastrophic for a governance app where people back something and walk away. 48–72h rounds, auto-renew, hub-offered holds. **Design for this on day one.**

### 3. It's capital-weighted, and that's plutocratic

Richer holders can back more. Conviction's time dimension softens it — patience substitutes for capital — but doesn't remove it. **Say so plainly.** The roadmap answer is combining conviction with a personhood signal, which is exactly the gap Vellum identified on CKB. Don't pretend you solved plutocracy.

### 4. Adoption needs the DAO itself

Quorum is a signalling layer unless the CKB Community Fund DAO adopts it. You can't make that happen in three days.

**Go-to-market answer:** run it in parallel with a real live proposal as an unofficial signal, show it reaches threshold where the official vote stalls, and take that to the stewards. That's a concrete, credible first step and a strong Quest 2.11 answer.

### 5. No binding execution

Quorum signals conviction. It does not move treasury funds. That's a feature for a hackathon (no custody risk) but a limitation to state.

### 6. Sybil resistance is only the channel reserve

~100 CKB per channel. At CKB's price that's cheap — the same arithmetic that killed identity-bonding in an earlier design. Many small channels beat one large one unless the hub limits channels per identity. **The hub does control channel grants**, so say that's the control, and that a personhood layer is the real fix.

### 7. Volatility and denomination

Holds are in CKB, which moves. RUSD can't fund a channel on testnet (verified). Price in CKB, roadmap RUSD, explain why.

### 8. Not yet tested

**The hold-and-refund cycle has not run against a live node.** Everything in §8 is source-verified; runtime is not. That's Phase 0.

---

## 15. Draft material for Quest 2

Raw material. **Rewrite in your own voice** — the quest warns against unedited AI text and these judges will notice.

**2.5 Value proposition:** Back the proposals you believe in without freezing your CKB for a month.

**2.7 Market research — do the arithmetic yourself, state assumptions:**
- **TAM:** DAO governance tooling across all chains. Anchor: participation consistently below 10% of token holders for major proposals.
- **SAM:** small-to-mid DAOs with capital-weighted voting and quorum thresholds.
- **SOM:** the CKB Community Fund DAO. You can name the exact failures: six proposals that failed Discussion or Voting in two biweekly updates, and one stalled at 40% of a 15M CKB quorum.
- Be explicit these are secondary sources and you did no primary research. **Honesty beats invented precision.**

**2.9 PMF beyond incentives:** The retention signal is proposals reaching threshold through accumulated conviction rather than deadline pushes — and supporters renewing holds voluntarily when nobody is asking them to.

**2.10 Validation:** Post in the Build on CKB Telegram and ask: *"would you back a proposal if it meant a refundable hold instead of a 30-day Nervos DAO lock?"* Five honest answers is real primary research, and almost nobody else will have any. You're talking to the exact affected population — they're in the hackathon's own support channel.

**2.12 Revenue:** Don't invent one. A governance layer for a community fund is public-goods shaped. Honest answer: grant-funded or DAO-funded, with a service tier for other DAOs later. **Never take a cut of the holds.** Say that.

**2.15 Risks:** Plutocracy, force-close UX, Sybil via multiple channels, no binding execution. All in §14.

---

## 16. Open questions

| # | Question | How to settle |
|---|---|---|
| 1 | **Does `cancel_invoice` reliably refund a held TLC on a live node?** | Phase 0. Everything depends on it. |
| 2 | **Can the browser WASM node create and pay hold invoices?** | Test `@nervosnetwork/fiber-js` directly. If not, the supporter side needs hub mediation — **changes the architecture.** |
| 3 | Does a held TLC reduce usable channel capacity for its whole life? | Determines how many concurrent backings are really possible. |
| 4 | Can a hold be cancelled and re-opened cleanly for auto-renew? | Core to the 48h renewal loop. |
| 5 | Practical minimum hold size | Verified minimum is 0, but find what works in practice. |
| 6 | Does the CKB DAO whitelist still exist as of Dec 2026? | Check current DAO V1.1 state before citing it. |
| 7 | Faucet rate limit — 10,000 CKB / 24h? | Claim and observe. |
| 8 | CKB price for any economics figures | Check at submission; state as a dated assumption. |

---

## Appendix — verification log

| Claim | Method | Confidence |
|---|---|---|
| `MAX_TLC_NUMBER_IN_FLIGHT = 125` | `fiber/channel.rs:385` | **High** — source |
| `DEFAULT_MIN_TLC_VALUE = 0` | `fiber/channel.rs:384`, `config.rs:61` | **High** — source |
| `MAX_PAYMENT_TLC_EXPIRY_LIMIT` = 2 weeks | `fiber/config.rs:58` | **High** — source |
| 0.1% routed TLC fee | `fiber/config.rs:65` | **High** — source |
| ~100 CKB channel reserve per side | `fiber/config.rs` | **High** — source |
| Expired offered TLC force-closes | `fiber/channel.rs`, both paths read | **High** — source |
| Hold invoice RPC exists | `rpc/invoice.rs` | **High** — source |
| No splicing | Full grep of cloned repo | **High** — source |
| Cell costs 61/93/121/2061 CKB | Measured, `@ckb-ccc/core` v1.25 | **High** — SDK |
| DAO 180-epoch multiples | RFC 0023 line 77 | **High** — spec |
| Fiber Desktop quorum shortfall | Nervos Talk thread 10317 | **High** — primary |
| Six failed DAO proposals | Biweekly Updates #21, #23 | **High** — primary |
| Metaforo binding + DAO lock to vote | Nervos Talk thread 10317 | **High** — primary |
| DAO V1.1 voter whitelist | Community code review, thread 10091 | **Medium** — one source, dated Mar 2026; **re-check before citing** |
| Hackathon rules, quests, prizes | Live CKBoost page read in-browser | **High** |
| Competitor list (24) | Web search | **Medium** — not exhaustive |
| Payout in CKB, no KYC | Another entrant's repo | **Low** — confirm in Telegram |
| **Hold-and-refund actually works** | **NOT TESTED** | **None — Phase 0** |

Live CKB testnet RPC was blocked by the workspace network allowlist, and a local devnet could not be started (auto mode denied running the downloaded binary). All chain-level verification is source-level: strong for constants, silent on runtime behaviour.
