// Phase 0 go/no-go: hold invoice -> pay -> HELD -> cancel -> refund -> re-hold.
// Hub (8227) issues hold invoices; voter (8237) pays them over a direct channel.
import crypto from "node:crypto";
import fs from "node:fs";

const HUB = "http://127.0.0.1:8227";
const VOTER = "http://127.0.0.1:8237";
const HUB_ADDR = "/ip4/127.0.0.1/tcp/8228/p2p/QmaV4nQo4nk7bFxNZ8vWRqm7PXF9LNf8ESCuw6oNuxggAL";
const CKB = 100_000_000n;
const hex = (n) => "0x" + BigInt(n).toString(16);
const ckb = (h) => (Number(BigInt(h)) / 1e8).toFixed(8);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = [];
const say = (s) => { console.log(s); log.push(s); };

let id = 0;
async function rpc(url, method, params = {}) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ id: ++id, jsonrpc: "2.0", method, params: [params] }),
  });
  const j = await res.json();
  if (j.error) throw new Error(`${method}: ${JSON.stringify(j.error)}`);
  return j.result;
}
const noParams = async (url, method) => {
  const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ id: ++id, jsonrpc: "2.0", method, params: [] }) });
  const j = await res.json(); if (j.error) throw new Error(JSON.stringify(j.error)); return j.result;
};

async function waitFor(desc, fn, timeoutMs = 600_000, every = 3000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    const v = await fn();
    if (v) return v;
    await sleep(every);
  }
  throw new Error(`timed out waiting for: ${desc}`);
}

async function voterChannel() {
  const { channels } = await rpc(VOTER, "list_channels", { pubkey: hubPk });
  return channels.find((c) => c.state.state_name === "ChannelReady") ?? channels[0];
}
function snapshot(c, label) {
  say(`  [${label}] local=${ckb(c.local_balance)} offered_tlc=${ckb(c.offered_tlc_balance)} ` +
      `remote=${ckb(c.remote_balance)} pending_tlcs=${c.pending_tlcs.length}`);
}

const hubPk = (await noParams(HUB, "node_info")).pubkey;
say(`hub pubkey ${hubPk}`);

// 1. connect + channel
await rpc(VOTER, "connect_peer", { address: HUB_ADDR }).catch((e) => say(`connect_peer: ${e.message}`));
let ch = await voterChannel();
if (!ch) {
  say("opening channel voter -> hub, 1000 CKB");
  await waitFor("peer connected", async () =>
    (await noParams(VOTER, "list_peers")).peers.some((p) => p.pubkey === hubPk), 60_000);
  await rpc(VOTER, "open_channel", { pubkey: hubPk, funding_amount: hex(1000n * CKB), public: false });
}
const t0 = Date.now();
ch = await waitFor("ChannelReady", async () => {
  const c = await voterChannel();
  if (c && c.state.state_name !== "ChannelReady") process.stdout.write(`.${c.state.state_name}`);
  return c?.state.state_name === "ChannelReady" ? c : null;
}, 900_000, 5000);
say(`\nchannel ready ${ch.channel_id} (waited ${((Date.now() - t0) / 1000).toFixed(0)}s)`);
snapshot(ch, "before");
const before = BigInt(ch.local_balance);

// 2. hold cycle
async function holdCycle(n, amountCkb) {
  say(`\n--- hold #${n}: ${amountCkb} CKB ---`);
  const preimage = "0x" + crypto.randomBytes(32).toString("hex");
  const payment_hash = "0x" + crypto.createHash("sha256").update(Buffer.from(preimage.slice(2), "hex")).digest("hex");
  const inv = await rpc(HUB, "new_invoice", {
    amount: hex(BigInt(Math.round(amountCkb * 1e8))),
    currency: "Fibt",
    description: `quorum phase0 hold ${n}`,
    payment_hash,
    hash_algorithm: "sha256",
    expiry: hex(3600),
  });
  say(`hub new_invoice (hold) ok, status=${(await rpc(HUB, "get_invoice", { payment_hash })).status}`);

  const pay = await rpc(VOTER, "send_payment", { invoice: inv.invoice_address, timeout: hex(120) });
  say(`voter send_payment -> ${pay.status}`);

  const held = await waitFor("invoice Received", async () => {
    const s = (await rpc(HUB, "get_invoice", { payment_hash })).status;
    return s === "Received" ? s : null;
  }, 120_000, 1000);
  say(`hub invoice status: ${held}  (HELD)`);
  const c1 = await voterChannel(); snapshot(c1, "held");
  const p1 = await rpc(VOTER, "get_payment", { payment_hash });
  say(`voter payment status while held: ${p1.status}`);

  const tc = Date.now();
  let cancelled;
  try {
    cancelled = await rpc(HUB, "cancel_invoice", { payment_hash });
    say(`hub cancel_invoice -> ${cancelled.status}`);
  } catch (e) {
    say(`hub cancel_invoice FAILED: ${e.message}`);
    return { ok: false };
  }
  const p2 = await waitFor("payment Failed", async () => {
    const p = await rpc(VOTER, "get_payment", { payment_hash });
    return p.status === "Failed" || p.status === "Success" ? p : null;
  }, 120_000, 500);
  const refundMs = Date.now() - tc;
  say(`voter payment -> ${p2.status} (${p2.failed_error ?? ""}) after ${refundMs}ms`);
  const c2 = await waitFor("tlc cleared", async () => {
    // Removed TLCs linger in pending_tlcs with a terminal RemoveAckConfirmed status.
    const c = await voterChannel();
    const live = c.pending_tlcs.filter((t) => !JSON.stringify(t.status).includes("RemoveAckConfirmed"));
    return live.length === 0 && BigInt(c.offered_tlc_balance) === 0n ? c : null;
  }, 60_000, 500);
  snapshot(c2, "after cancel");
  const ok = p2.status === "Failed" && BigInt(c2.local_balance) === before;
  say(`refund exact: ${BigInt(c2.local_balance) === before} (delta ${ckb(BigInt(c2.local_balance) - before)} CKB)`);
  return { ok, refundMs };
}

const r1 = await holdCycle(1, 10);
const r2 = await holdCycle(2, 0.5);
const r3 = await holdCycle(3, 0.00000001); // 1 shannon: practical minimum

say(`\nRESULT hold1=${r1.ok} renew(hold2)=${r2.ok} tiny(hold3)=${r3.ok}`);
fs.writeFileSync("phase0-run.log", log.join("\n") + "\n");
