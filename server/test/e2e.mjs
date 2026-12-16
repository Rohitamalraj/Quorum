// End-to-end against live testnet nodes: back -> held -> auto-renew handoff -> withdraw -> refund.
// Needs the hub and dev voter nodes running and a server started with HOLD_RENEW_AFTER_MS=60000.
const API = process.env.API ?? "http://127.0.0.1:8788";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function api(path, body) {
  const r = await fetch(API + path, body ? { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) } : {});
  const j = await r.json();
  if (!r.ok) throw new Error(`${path}: ${JSON.stringify(j)}`);
  return j;
}
const voterBal = async () => {
  const v = await api("/api/dev/voter");
  const c = v.channels.find((c) => c.state.state_name === "ChannelReady");
  return { pubkey: v.pubkey, local: Number(BigInt(c.local_balance)) / 1e8, offered: Number(BigInt(c.offered_tlc_balance)) / 1e8 };
};
async function until(desc, fn, ms = 60_000) {
  const t0 = Date.now();
  for (;;) { const v = await fn(); if (v) return v; if (Date.now() - t0 > ms) throw new Error("timeout: " + desc); await sleep(1000); }
}

console.log("health", await api("/api/health"));
const start = await voterBal();
console.log("voter before", start);

const [p] = await api("/api/proposals");
const b = await api(`/api/proposals/${p.id}/back`, { amountCkb: 5 });
console.log("back ->", b.backingId, b.paymentHash.slice(0, 12));
await api("/api/dev/voter/pay", { invoice: b.invoice, tlcExpiryMs: b.tlcExpiryMs });

let d = await until("held", async () => {
  const d = await api(`/api/proposals/${p.id}`);
  return d.backings.find((x) => x.id === b.backingId)?.state === "held" ? d : null;
});
let mine = d.backings.find((x) => x.id === b.backingId);
console.log("held: voter", mine.voterPubkey?.slice(0, 12), "stake", d.stakeCkb, "conviction", d.conviction.toFixed(6));
console.log("voter while held", await voterBal());
const tlcH = (mine.holds[0].tlcExpiry - Date.now()) / 3600_000;
console.log("TLC expiry in", tlcH.toFixed(1), "h");

// Renewal: server opens a new hold ~60s after held; our client pays it.
const ren = await until("renewal invoice", async () => (await api(`/api/voters/${start.pubkey}/renewals`))[0], 120_000);
console.log("renewal invoice for backing", ren.backingId);
await api("/api/dev/voter/pay", { invoice: ren.invoice, tlcExpiryMs: ren.tlcExpiryMs });
d = await until("handoff", async () => {
  const d = await api(`/api/proposals/${p.id}`);
  const m = d.backings.find((x) => x.id === b.backingId);
  return m.holds.length === 2 && m.holds[0].state === "cancelled" && m.holds[1].state === "held" ? d : null;
});
mine = d.backings.find((x) => x.id === b.backingId);
console.log("handoff:", mine.holds.map((h) => `${h.state}/${h.endReason ?? "-"}`).join(" -> "), "stake", d.stakeCkb);
console.log("voter after handoff", await voterBal());

await api(`/api/backings/${b.backingId}/withdraw`, {});
const end = await until("refund", async () => { const v = await voterBal(); return v.offered === 0 ? v : null; });
d = await api(`/api/proposals/${p.id}`);
console.log("withdrawn: voter", end, "stake", d.stakeCkb, "conviction", d.conviction.toFixed(6), "(decaying)");
console.log(end.local === start.local ? "PASS: refund exact" : `FAIL: delta ${end.local - start.local}`);
