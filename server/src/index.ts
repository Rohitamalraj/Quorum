import { createHash } from "node:crypto";
import Fastify from "fastify";
import cors from "@fastify/cors";
import { config } from "./config.ts";
import { q } from "./db.ts";
import { rpc } from "./fiber.ts";
import { back, withdraw, tick, pendingForVoter, UserError } from "./holds.ts";
import { proposalView, proposalDetail, publicConfig } from "./views.ts";
import { seedIfEmpty } from "./seed.ts";
import { fundsStatus, sponsor, sponsorInfo } from "./sponsor.ts";
import { writeRecord, recordsFor, verify, STATUS } from "./records.ts";

const app = Fastify({ logger: { level: "warn" } });
await app.register(cors, { origin: true });

app.setErrorHandler((err, _req, reply) => {
  if (err instanceof UserError) return reply.code(400).send({ error: err.message });
  app.log.error(err);
  return reply.code(500).send({ error: err.message });
});

app.get("/api/health", async () => {
  const hub = await rpc(config.hubRpc, "node_info").catch((e) => ({ error: String(e) }));
  const funds = "error" in hub ? null : await fundsStatus((hub as any).default_funding_lock_script);
  return { ok: !("error" in hub), hubPubkey: (hub as any).pubkey, hubVersion: (hub as any).version, funds };
});
app.get("/api/config", async () => publicConfig());

app.get("/api/proposals", async () => q.proposals().map((p) => proposalView(p)));
app.get<{ Params: { id: string } }>("/api/proposals/:id", async (req, reply) => {
  const p = q.proposal(Number(req.params.id));
  return p ? proposalDetail(p) : reply.code(404).send({ error: "not found" });
});
app.post<{ Body: { title: string; summary: string; author: string; askCkb: number; link?: string } }>(
  "/api/proposals", async (req) => {
    const { title, summary, author, askCkb, link } = req.body ?? ({} as any);
    if (!title || !summary || !author || !(askCkb > 0)) throw new UserError("title, summary, author and askCkb are required");
    return { id: q.insertProposal({ title, summary, author, ask_ckb: askCkb, link: link ?? null, created_at: Date.now() }) };
  });

app.post<{ Params: { id: string }; Body: { amountCkb: number } }>("/api/proposals/:id/back", async (req) =>
  back(Number(req.params.id), Number(req.body?.amountCkb)));
app.post<{ Params: { id: string } }>("/api/backings/:id/withdraw", async (req) => {
  await withdraw(Number(req.params.id));
  return { ok: true };
});
app.get<{ Params: { pubkey: string } }>("/api/voters/:pubkey/backings", async (req) =>
  q.backingsByVoter(req.params.pubkey).map((b) => ({ ...b, proposal: q.proposal(b.proposal_id)?.title })));
app.get<{ Params: { pubkey: string } }>("/api/voters/:pubkey/renewals", async (req) => pendingForVoter(req.params.pubkey));

// ---- L1 records -----------------------------------------------------------------------
app.get<{ Params: { id: string } }>("/api/proposals/:id/records", async (req) => recordsFor(Number(req.params.id)));
app.post<{ Params: { id: string } }>("/api/proposals/:id/records", async (req) =>
  writeRecord(Number(req.params.id), STATUS.snapshot));
app.get<{ Params: { tx: string } }>("/api/records/:tx/verify", async (req) => {
  if (!/^0x[0-9a-f]{64}$/.test(req.params.tx)) throw new UserError("bad tx hash");
  return verify(req.params.tx);
});

// ---- Browser wallet onboarding ---------------------------------------------------------

/** Fiber peer id: base58 of the sha2-256 multihash of the compressed secp256k1 pubkey. */
function peerIdOf(pubkeyHex: string): string {
  const mh = Buffer.concat([Buffer.from([0x12, 0x20]), createHash("sha256").update(Buffer.from(pubkeyHex, "hex")).digest()]);
  const A = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
  let n = BigInt("0x" + mh.toString("hex")), out = "";
  while (n > 0n) { out = A[Number(n % 58n)] + out; n /= 58n; }
  return out;
}
app.get("/api/hub", async () => {
  const info = await rpc(config.hubRpc, "node_info");
  const wsAddr = config.hubPublicHost
    ? `/dns4/${config.hubPublicHost}/tcp/443/wss/p2p/${peerIdOf(info.pubkey)}`
    : config.hubWsAddr;
  return { pubkey: info.pubkey, wsAddr, tlcExpiryMs: config.hold.tlcExpiryMs, channelCkb: config.sponsor.channelCkb,
           ckbRpc: "https://testnet.ckbapp.dev/" };
});
// A browser node that reloads keeps its key but loses its socket; the hub may still hold the
// dead session and ignore the new dial. Dropping it lets the fresh connection through.
app.post<{ Body: { pubkey: string } }>("/api/hub/reset-peer", async (req) => {
  const pubkey = String(req.body?.pubkey ?? "");
  if (!/^0[23][0-9a-f]{64}$/.test(pubkey)) throw new UserError("bad pubkey");
  await rpc(config.hubRpc, "disconnect_peer", { pubkey }).catch(() => {});
  return { ok: true };
});
app.get("/api/testnet/sponsor", async () => sponsorInfo());
app.post<{ Body: { address: string } }>("/api/testnet/sponsor", async (req) => sponsor(String(req.body?.address ?? "")));

// ---- Dev-only voter wallet (MOCKED in the product sense) -------------------------------
// Proxies a native voter node so the app works before the in-browser WASM node is wired.
// The payment itself is real Fiber; what's mocked is that the wallet lives on the server.
app.get("/api/dev/voter", async () => {
  const info = await rpc(config.devVoterRpc, "node_info");
  const { channels } = await rpc(config.devVoterRpc, "list_channels", {});
  return { pubkey: info.pubkey, channels };
});
app.post<{ Body: { invoice: string; tlcExpiryMs?: number } }>("/api/dev/voter/pay", async (req) => {
  const { invoice, tlcExpiryMs } = req.body;
  const expiry = BigInt(tlcExpiryMs ?? config.hold.tlcExpiryMs);
  return rpc(config.devVoterRpc, "send_payment", {
    invoice, timeout: "0x78",
    final_tlc_expiry_delta: "0x" + expiry.toString(16),
    tlc_expiry_limit: "0x" + (expiry + 24n * 3600_000n).toString(16), // headroom for the random expiry reserve
  });
});

// ---- Loop ------------------------------------------------------------------------------
async function loop() {
  await tick().catch((e) => console.error("tick:", e.message));
  for (const p of q.proposals()) {
    if (!p.passed_at && proposalView(p).progress >= 1) {
      q.markPassed(p.id, Date.now());
      // Permanent L1 record of the pass. Failure is logged; the pass itself stands.
      writeRecord(p.id, STATUS.passed)
        .then((r) => r && console.log(`proposal ${p.id} passed; L1 record ${r.txHash}`))
        .catch((e) => console.error(`proposal ${p.id} record failed:`, e.message));
    }
  }
  setTimeout(loop, config.pollMs);
}

/** Hourly: log a warning if the hub or sponsor is running low on chain. */
async function watchFunds() {
  const hub = await rpc(config.hubRpc, "node_info").catch(() => null);
  if (hub) {
    const { low } = await fundsStatus(hub.default_funding_lock_script).catch(() => ({ low: [] as string[] }));
    for (const w of low) console.warn(`LOW FUNDS: ${w}`);
  }
  setTimeout(watchFunds, 3600_000);
}

seedIfEmpty();
await app.listen({ port: config.port, host: "127.0.0.1" });
console.log(`quorum server on :${config.port}  hub ${config.hubRpc}  conviction x${config.conviction.timeScale}`);
loop();
void watchFunds();
