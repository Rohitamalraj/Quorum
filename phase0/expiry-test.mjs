// What happens to a HELD hold invoice when its invoice expiry passes?
// Also reports the TLC expiry the hub sets for a given final_expiry_delta.
import crypto from "node:crypto";

const HUB = "http://127.0.0.1:8227";
const VOTER = "http://127.0.0.1:8237";
let id = 0;
async function rpc(url, method, params) {
  const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ id: ++id, jsonrpc: "2.0", method, params: params ? [params] : [] }) });
  const j = await r.json(); if (j.error) throw new Error(`${method}: ${JSON.stringify(j.error)}`); return j.result;
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const payment_hash = "0x" + crypto.randomBytes(32).toString("hex"); // no preimage exists
const FINAL_DELTA_H = 72;
const inv = await rpc(HUB, "new_invoice", {
  amount: "0x5f5e100", currency: "Fibt", description: "expiry test", payment_hash,
  hash_algorithm: "sha256", expiry: "0x3c", final_expiry_delta: "0x" + (FINAL_DELTA_H * 3600_000).toString(16),
});
await rpc(VOTER, "send_payment", { invoice: inv.invoice_address, timeout: "0x78" });
for (let i = 0; i < 30; i++) {
  if ((await rpc(HUB, "get_invoice", { payment_hash })).status === "Received") break;
  await sleep(1000);
}
const tlc = async () => (await rpc(VOTER, "list_channels", {})).channels[0].pending_tlcs.find((t) => t.payment_hash === payment_hash);
const t = await tlc();
console.log("held; TLC expiry in", ((Number(BigInt(t.expiry)) - Date.now()) / 3600_000).toFixed(2), "h; status", JSON.stringify(t.status));

const start = Date.now();
for (;;) {
  const inv2 = await rpc(HUB, "get_invoice", { payment_hash });
  const p = await rpc(VOTER, "get_payment", { payment_hash });
  const tt = await tlc();
  console.log(`${((Date.now() - start) / 1000).toFixed(0)}s invoice=${inv2.status} payment=${p.status} tlc=${JSON.stringify(tt?.status)}`);
  if (p.status === "Failed" || Date.now() - start > 150_000) break;
  await sleep(15_000);
}
const after = await rpc(HUB, "get_invoice", { payment_hash });
if (after.status === "Received") {
  const c = await rpc(HUB, "cancel_invoice", { payment_hash });
  console.log("cancel after invoice expiry ->", c.status);
  await sleep(2000);
  console.log("payment ->", (await rpc(VOTER, "get_payment", { payment_hash })).status);
}
