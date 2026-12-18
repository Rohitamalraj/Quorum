// TESTNET ONLY. Sends new browser wallets enough on-chain CKB to open their first
// Fiber channel, so a judge can try Quorum without visiting a faucet.
// On mainnet a voter funds their own channel; this module refuses to run there.
import { ccc } from "@ckb-ccc/core";
import { db } from "./db.ts";
import { config } from "./config.ts";
import { UserError } from "./holds.ts";

db.exec(`CREATE TABLE IF NOT EXISTS sponsorships (
  address TEXT PRIMARY KEY, tx_hash TEXT NOT NULL, amount_ckb REAL NOT NULL, created_at INTEGER NOT NULL)`);

const client = new ccc.ClientPublicTestnet();
const signer = process.env.SPONSOR_KEY ? new ccc.SignerCkbPrivateKey(client, process.env.SPONSOR_KEY) : null;

export async function sponsorInfo() {
  if (!signer) return { enabled: false as const };
  const address = await signer.getRecommendedAddress();
  const balance = Number(await signer.getBalance()) / 1e8;
  return { enabled: true as const, address, balanceCkb: balance, grantCkb: config.sponsor.grantCkb };
}

export async function sponsor(address: string) {
  if (!signer) throw new UserError("testnet sponsor is not configured");
  const prior = db.prepare("SELECT tx_hash FROM sponsorships WHERE address = ?").get(address) as { tx_hash: string } | undefined;
  if (prior) return { txHash: prior.tx_hash, already: true };
  const today = db.prepare("SELECT COUNT(*) AS n FROM sponsorships WHERE created_at > ?").get(Date.now() - 86_400_000) as { n: number };
  if (today.n >= config.sponsor.dailyLimit) throw new UserError("daily sponsorship limit reached; use https://faucet.nervos.org");

  let to: ccc.Address;
  try {
    to = await ccc.Address.fromString(address, client);
  } catch {
    throw new UserError("not a CKB testnet address");
  }
  if (!address.startsWith("ckt1")) throw new UserError("testnet addresses only");

  const tx = ccc.Transaction.from({
    outputs: [{ lock: to.script, capacity: ccc.fixedPointFrom(config.sponsor.grantCkb) }],
  });
  await tx.completeInputsByCapacity(signer);
  await tx.completeFeeBy(signer, 1000);
  const txHash = await signer.sendTransaction(tx);
  db.prepare("INSERT INTO sponsorships VALUES (?,?,?,?)").run(address, txHash, config.sponsor.grantCkb, Date.now());
  return { txHash, already: false };
}

// ---- Funds monitoring -------------------------------------------------------------------
// The hub puts up its side of every channel from its on-chain balance, and the sponsor pays
// each new wallet's grant. Either running dry quietly breaks onboarding, so watch both.

interface FiberScript { code_hash: string; hash_type: string; args: string }
let fundsCache: { at: number; value: FundsStatus } | null = null;
export interface FundsStatus { hubCkb: number | null; sponsorCkb: number | null; low: string[] }

export async function fundsStatus(hubLock: FiberScript | undefined): Promise<FundsStatus> {
  if (fundsCache && Date.now() - fundsCache.at < 60_000) return fundsCache.value;
  const hubCkb = hubLock
    ? Number(await client.getBalance([ccc.Script.from({ codeHash: hubLock.code_hash, hashType: hubLock.hash_type as ccc.HashType, args: hubLock.args })]).catch(() => -1n)) / 1e8
    : null;
  const sponsorCkb = signer ? Number(await signer.getBalance().catch(() => -1n)) / 1e8 : null;
  const low: string[] = [];
  if (hubCkb !== null && hubCkb >= 0 && hubCkb < config.funds.hubLowCkb) low.push(`hub has ${Math.round(hubCkb)} CKB on chain (below ${config.funds.hubLowCkb})`);
  if (sponsorCkb !== null && sponsorCkb >= 0 && sponsorCkb < config.funds.sponsorLowCkb) low.push(`sponsor has ${Math.round(sponsorCkb)} CKB (below ${config.funds.sponsorLowCkb})`);
  const value = { hubCkb, sponsorCkb, low };
  fundsCache = { at: Date.now(), value };
  return value;
}
