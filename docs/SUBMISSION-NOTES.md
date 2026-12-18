# Submission fact sheet (19 answers)

**These are facts to write from, not answers to paste.** Quest 2 warns: "Do not submit unedited AI generated content." Write each answer in your own words. Items marked **YOU** need input only you can give.

## Quest 2

1. **Team update:** **YOU**. If you are solo: "N/A".
2. **Team name:** **YOU**.
3. **Overview:** a CKB governance app. You back proposals with refundable Fiber holds instead of a 30-day Nervos DAO lock; conviction builds over time; withdrawal is instant; passes are recorded on L1.
4. **Problem:** voting requires a 180-epoch DAO lock, a Metaforo binding and (reportedly) a whitelist. Fiber Desktop v1 reached 5,970,865 of 15,000,000 CKB (~40%) of quorum. In Biweekly #21 and #23, six proposals failed or barely passed. *Check that the whitelist still exists before citing it (brief §16.6).*
5. **Value prop:** support proposals without freezing your CKB for a month.
6. **Audience:** CKB Community Fund DAO proposers and holders who are shut out by the lock. Secondary: small DAOs with quorum problems. **Not for:** large DAOs that use delegates, anyone needing binding execution, or one-person-one-vote governance.
7. **Market:** TAM is DAO governance tooling; SAM is small and mid-sized capital-weighted DAOs; SOM is the CKB Community Fund DAO. State that these are secondary sources and that you did no primary sizing.
8. **Competition:** about 24 other Fiber hackathon entries, all payments, metering or escrow; none do governance. Prior art: 1Hive / Commons Stack conviction voting and Lightning Pool. What is new: commitment that is continuous, free and reversible, which was impractical before payment channels.
9. **PMF:** too early to claim. The signal to watch: supporters renewing holds without being prompted, and proposals reaching threshold through accumulated conviction.
10. **Validation:** **YOU**. Brief's idea: ask in the Build on CKB Telegram, "would you back via a refundable hold instead of a 30-day lock?" Quote the real replies.
11. **GTM:** run Quorum alongside a live DAO proposal as an unofficial signal, then take the result to the stewards. Onboarding is a browser wallet with no install.
12. **Revenue:** public-goods shaped: grant or DAO funded, with a later service tier for other DAOs. **Never take a cut of holds.** Costs: one hub node, channel liquidity, about 135 CKB per record (refundable if the cell is consumed). No token incentives.
13. **Fiber use:**
    - hold invoices (`new_invoice` with `payment_hash` and no preimage), held as a TLC;
    - `cancel_invoice` refunds;
    - 11-day TLC (Fiber caps at 14), renewed on each visit, with a guard that refunds 36 h before expiry, because an expired offered TLC force-closes the channel;
    - fiber-js WASM in the browser;
    - one direct channel to the hub, so no routing fees.
14. **Tech:**
    - Stack: fnn v0.10.1, fiber-js, Node, Fastify, `node:sqlite`, @ckb-ccc/core, Next.js 16.
    - Works / mocked: see the README table.
    - Next: import real DAO proposals, a personhood signal, multiple hubs, RUSD holds, and consuming record cells to refund their capacity.
15. **Risks:**
    - plutocracy (softened by time);
    - Sybil cost is about 100 CKB of reserve;
    - force-close UX (mitigated);
    - no binding execution;
    - CKB volatility.
    - Regulation: Quorum holds no custody and never settles, but get legal advice before any real-money deployment.

## Quest 3

1. **Pitch:** the brief has a draft in §7. Shorten it to 2–3 sentences of your own.
2. **Video:** **YOU** record it with [DEMO-SCRIPT.md](DEMO-SCRIPT.md). Upload it unlisted to YouTube and submit the link (no attachments allowed).
3. **Hosted demo:** https://quorumfiber.duckdns.org (CKB testnet). Instructions for judges are in the README's "Try it" section: desktop Chrome, one tab, get testnet CKB from the in-app sponsor, wait 3–6 minutes for the channel to confirm, back a proposal, then withdraw. Source: https://github.com/Rohitamalraj/Quorum
4. **Works / next:** the README table plus Q14. Add what changed since Quest 2.

**Also:** claim the $20 AI allowance. **Check the CKB price on the day** if you quote any CKB amounts in money terms, and say what date the price is from.
