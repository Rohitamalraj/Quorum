// Can a voter with ZERO on-chain CKB get a usable channel from the hub?
// hub opens -> unfunded node accepts with funding 0 -> hub pushes starter CKB by keysend
// -> unfunded node pays a Quorum hold -> cancel -> refund.
import crypto from "node:crypto";
import fs from "node:fs";

const HUB = "http://127.0.0.1:8227";
const FRESH = "http://127.0.0.1:8247";
const HUB_ADDR = "/ip4/127.0.0.1/tcp/8228/p2p/QmaV4nQo4nk7bFxNZ8vWRqm7PXF9LNf8ESCuw6oNuxggAL";
let id = 0;
async function rpc(url, method, params) {
  const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ id: ++id, jsonrpc: "2.0", method, params: params ? [params] : [] }) });
  const j = await r.json(); if (j.error) throw new Error(`${method}: ${JSON.stringify(j.error)}`); return j.result;
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ckb = (h) => Number(BigInt(h)) / 1e8;
async function until(desc, fn, ms = 600_000, every = 3000) {
  const t0 = Date.now();
  for (;;) { const v = await fn(); if (v) return v; if (Date.now() - t0 > ms) throw new Error("timeout: " + desc); await sleep(every); }
}

const fresh = await rpc(FRESH, "node_info");
const hubPk = (await rpc(HUB, "node_info")).pubkey;
console.log("fresh", fresh.pubkey);
await rpc(FRESH, "connect_peer", { address: HUB_ADDR }).catch((e) => console.log(e.message));
await until("peers", async () => (await rpc(FRESH, "list_peers")).peers.some((p) => p.pubkey === hubPk), 30_000, 1000);

let ch = (await rpc(HUB, "list_channels", { pubkey: fresh.pubkey })).channels[0];
if (!ch) {
  const open = await rpc(HUB, "open_channel", { pubkey: fresh.pubkey, funding_amount: "0x" + (300n * 100_000_000n).toString(16), public: false });
  console.log("hub open_channel temp id", open.temporary_channel_id);
  // The acceptor must accept explicitly: auto-accept is off because it has nothing to fund with.
  await until("accept", async () => {
    try {
      const r = await rpc(FRESH, "accept_channel", { temporary_channel_id: open.temporary_channel_id, funding_amount: "0x0" });
      console.log("fresh accept_channel ->", r.channel_id);
      return true;
    } catch (e) { console.log("accept retry:", e.message.slice(0, 160)); return false; }
  }, 60_000, 2000);
}
ch = await until("ready", async () => {
  const c = (await rpc(FRESH, "list_channels", { pubkey: hubPk })).channels[0];
  if (c) process.stdout.write(`.${c.state.state_name}`);
  return c?.state.state_name === "ChannelReady" ? c : null;
}, 900_000, 5000);
console.log("\nready. fresh local", ckb(ch.local_balance), "remote", ckb(ch.remote_balance));

// Starter grant: hub pushes 50 CKB to the new voter.
if (ckb(ch.local_balance) < 1) {
  const p = await rpc(HUB, "send_payment", { target_pubkey: fresh.pubkey, amount: "0x" + (50n * 100_000_000n).toString(16), keysend: true });
  await until("keysend", async () => (await rpc(HUB, "get_payment", { payment_hash: p.payment_hash })).status === "Success", 60_000, 1000);
  ch = (await rpc(FRESH, "list_channels", { pubkey: hubPk })).channels[0];
  console.log("after starter grant: fresh local", ckb(ch.local_balance));
}

// The unfunded voter backs a proposal.
const payment_hash = "0x" + crypto.randomBytes(32).toString("hex");
const inv = await rpc(HUB, "new_invoice", { amount: "0x" + (5n * 100_000_000n).toString(16), currency: "Fibt", payment_hash, hash_algorithm: "sha256", expiry: "0xe10" });
await rpc(FRESH, "send_payment", { invoice: inv.invoice_address, final_tlc_expiry_delta: "0x" + (72 * 3600_000).toString(16), tlc_expiry_limit: "0x" + (72 * 3600_000).toString(16) });
await until("held", async () => (await rpc(HUB, "get_invoice", { payment_hash })).status === "Received", 30_000, 1000);
let c2 = (await rpc(FRESH, "list_channels", { pubkey: hubPk })).channels[0];
console.log("HELD by unfunded voter: offered", ckb(c2.offered_tlc_balance));
await rpc(HUB, "cancel_invoice", { payment_hash });
await until("refund", async () => (await rpc(FRESH, "get_payment", { payment_hash })).status === "Failed", 30_000, 500);
c2 = (await rpc(FRESH, "list_channels", { pubkey: hubPk })).channels[0];
console.log("refunded: offered", ckb(c2.offered_tlc_balance), "local", ckb(c2.local_balance));
