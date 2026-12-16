// Starter proposals so a fresh database isn't empty. Titles echo real CKB Community
// Fund DAO proposals; the asks are scaled to testnet amounts. No backings are seeded.
import { q } from "./db.ts";

const proposals = [
  {
    title: "Fiber Desktop v1: ground-up rebuild",
    summary: "A desktop app for running a Fiber node without the command line. The real DAO vote stalled at ~40% of quorum — not rejected, just unattended.",
    author: "fiber-desktop team",
    ask_ckb: 40_000,
    link: "https://talk.nervos.org/t/dis-fiber-desktop-v1-ground-up-rebuild-and-launch-fnn-desktop-app/10317",
  },
  {
    title: "Fiber Python SDK",
    summary: "A Python client for Fiber RPC so data and backend developers can integrate payments. Failed the Discussion Stage in Biweekly Update #21.",
    author: "community",
    ask_ckb: 15_000,
    link: null,
  },
  {
    title: "Pocket Node for iOS",
    summary: "A light CKB node for iPhone. Passed with 52.77% Yes in Biweekly Update #23.",
    author: "community",
    ask_ckb: 25_000,
    link: null,
  },
];

export function seedIfEmpty() {
  if (q.proposals().length) return;
  const t = Date.now();
  proposals.forEach((p, i) => q.insertProposal({ ...p, created_at: t - i * 1000 }));
}
