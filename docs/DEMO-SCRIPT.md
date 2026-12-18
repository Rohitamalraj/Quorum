# Demo video script (target 3–4 min)

One journey: **back → conviction climbing → withdraw → instant refund**. Open on a person backing a proposal, never on an RPC call (Rule 3).

## Before recording

- Hub fnn, server and web are running. Use a fresh Chrome profile so the wallet onboarding is shown.
- Give one proposal some existing backers whose holds have been open a long time, so the patient-vs-big comparison has data.
- Have a CKB testnet explorer tab ready for the L1 record transaction.

## Shots

| # | Time | Screen | Say |
|---|---|---|---|
| 1 | 0:00 | Proposal list | "Voting in the CKB Community Fund DAO costs a 30-day Nervos DAO lock. Fiber Desktop stalled at 40% of quorum. Quorum replaces the lock with a refundable Fiber hold." |
| 2 | 0:20 | Create wallet | "This is a Fiber node running in the browser. **Mocked:** a testnet sponsor sends 400 CKB so the wallet can fund its channel to the hub." (Cut the 3–6 minute channel confirmation wait.) |
| 3 | 0:50 | Proposal page, click Back 10 CKB | "Backing pays a hold invoice. The CKB is locked in *my* channel. It's not spent, and the hub can't take it: no preimage exists." |
| 4 | 1:20 | Conviction bar and chart climbing | "Conviction grows the longer I hold. The threshold scales with the ask." Point at the supporter list: the patient small backer beats the large new one. |
| 5 | 1:50 | My backings | "Each hold lasts 11 days and renews whenever I open Quorum, so my support stays live for days after I close the tab. A guard refunds it well before Fiber's expiry could force-close my channel." |
| 6 | 2:10 | Click **Withdraw** | "Withdrawing is `cancel_invoice`. The refund is instant and free." Show the balance restored. **This is the product.** |
| 7 | 2:35 | How it works page: Fiber Desktop counterfactual | "With conviction there is no deadline to miss." |
| 8 | 2:55 | Records panel on a passed proposal, then the explorer | "When a proposal passes, Quorum writes a record cell to CKB L1, and anyone can verify it against the proposal." |
| 9 | 3:20 | Close | Recap the mocked parts: sponsor funding, proposals created in-app, the pass is a signal only. |

Passing takes days in real time. For shot 8, show the already-passed proposal from the accelerated run (`CONVICTION_TIME_SCALE`) and **say it was accelerated**.
