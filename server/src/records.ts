// Permanent CKB L1 records of proposal outcomes.
//
// Each record is a plain data cell. Its data commits to the proposal's exact content (a
// blake2b hash of its canonical JSON) and to the conviction numbers at that moment, so anyone
// can read the cell back from chain and check it against what Quorum shows. Destroying the
// cell later returns its capacity; the transaction that created it stays on chain.
//
// Layout (little-endian), 74 bytes:
//   0  magic "QRM1"        4
//   4  version              1   (1)
//   5  status               1   0 = snapshot, 1 = passed
//   6  proposal hash        32  ckbHash(canonicalJson(proposal))
//  38  at (ms)              8
//  46  conviction           8   milli-CKB-days
//  54  threshold            8   milli-CKB-days
//  62  stake                8   shannons
//  70  supporters           4
import { ccc } from "@ckb-ccc/core";
import { db, q, type Proposal } from "./db.ts";
import { proposalView } from "./views.ts";
import { UserError } from "./holds.ts";

db.exec(`CREATE TABLE IF NOT EXISTS records (
  tx_hash     TEXT PRIMARY KEY,
  proposal_id INTEGER NOT NULL,
  status      INTEGER NOT NULL,
  data        TEXT NOT NULL,
  created_at  INTEGER NOT NULL
)`);

const MAGIC = [0x51, 0x52, 0x4d, 0x31]; // "QRM1"
const LEN = 74;
export const STATUS = { snapshot: 0, passed: 1 } as const;

const client = new ccc.ClientPublicTestnet();
const key = process.env.RECORD_KEY ?? process.env.SPONSOR_KEY;
const signer = key ? new ccc.SignerCkbPrivateKey(client, key) : null;

/** The fields a record commits to, in a fixed order. Changing any of them changes the hash. */
export function canonicalJson(p: Proposal): string {
  return JSON.stringify({
    id: p.id, title: p.title, summary: p.summary, author: p.author,
    ask_ckb: p.ask_ckb, link: p.link, created_at: p.created_at,
  });
}
export const proposalHash = (p: Proposal) => ccc.hashCkb(ccc.bytesFrom(canonicalJson(p), "utf8"));

export interface RecordData {
  status: number;
  proposalHash: string;
  at: number;
  conviction: number;
  threshold: number;
  stakeCkb: number;
  supporters: number;
}

export function encode(r: RecordData): Uint8Array {
  const buf = new Uint8Array(LEN);
  const dv = new DataView(buf.buffer);
  buf.set(MAGIC, 0);
  dv.setUint8(4, 1);
  dv.setUint8(5, r.status);
  buf.set(ccc.bytesFrom(r.proposalHash), 6);
  dv.setBigUint64(38, BigInt(r.at), true);
  dv.setBigUint64(46, BigInt(Math.round(r.conviction * 1000)), true);
  dv.setBigUint64(54, BigInt(Number.isFinite(r.threshold) ? Math.round(r.threshold * 1000) : 0), true);
  dv.setBigUint64(62, BigInt(Math.round(r.stakeCkb * 1e8)), true);
  dv.setUint32(70, r.supporters, true);
  return buf;
}

export function decode(hex: string): RecordData | null {
  const buf = ccc.bytesFrom(hex);
  if (buf.length !== LEN || MAGIC.some((m, i) => buf[i] !== m)) return null;
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  return {
    status: dv.getUint8(5),
    proposalHash: ccc.hexFrom(buf.slice(6, 38)),
    at: Number(dv.getBigUint64(38, true)),
    conviction: Number(dv.getBigUint64(46, true)) / 1000,
    threshold: Number(dv.getBigUint64(54, true)) / 1000,
    stakeCkb: Number(dv.getBigUint64(62, true)) / 1e8,
    supporters: dv.getUint32(70, true),
  };
}

/** Write a record cell for a proposal's current state. */
export async function writeRecord(proposalId: number, status: number) {
  if (!signer) throw new UserError("no L1 key configured for records");
  const p = q.proposal(proposalId);
  if (!p) throw new UserError("no such proposal");

  const recent = db.prepare("SELECT created_at FROM records WHERE proposal_id = ? AND status = ? ORDER BY created_at DESC LIMIT 1")
    .get(proposalId, status) as { created_at: number } | undefined;
  if (status === STATUS.passed && recent) return null; // one pass record per proposal
  if (status === STATUS.snapshot && recent && Date.now() - recent.created_at < 10 * 60_000)
    throw new UserError("a snapshot was recorded less than 10 minutes ago");

  const v = proposalView(p);
  const data = encode({
    status, proposalHash: proposalHash(p), at: Date.now(),
    conviction: v.conviction, threshold: v.threshold, stakeCkb: v.stakeCkb, supporters: v.supporters,
  });
  const { script: lock } = await signer.getRecommendedAddressObj();
  const tx = ccc.Transaction.from({ outputs: [{ lock }], outputsData: [data] });
  // Capacity = exactly what the cell occupies (lock + data + 8 bytes for capacity itself).
  tx.outputs[0].capacity = ccc.fixedPointFrom(tx.outputs[0].occupiedSize + data.length);
  await tx.completeInputsByCapacity(signer);
  await tx.completeFeeBy(signer, 1000);
  const txHash = await signer.sendTransaction(tx);
  db.prepare("INSERT INTO records VALUES (?,?,?,?,?)").run(txHash, proposalId, status, ccc.hexFrom(data), Date.now());
  return { txHash, capacityCkb: Number(tx.outputs[0].capacity) / 1e8 };
}

export function recordsFor(proposalId: number) {
  return (db.prepare("SELECT * FROM records WHERE proposal_id = ? ORDER BY created_at DESC").all(proposalId) as
    { tx_hash: string; status: number; data: string; created_at: number }[])
    // Label last so the decoded numeric status doesn't overwrite it.
    .map((r) => ({ ...decode(r.data)!, txHash: r.tx_hash, createdAt: r.created_at,
                   status: r.status === STATUS.passed ? "passed" : "snapshot" }));
}

/**
 * Read a record back from chain, independently of our database, and check it
 * against the proposal as Quorum serves it now.
 */
export async function verify(txHash: string) {
  const res = await client.getTransaction(txHash);
  if (!res) return { found: false as const };
  const dataHex = res.transaction.outputsData[0];
  const rec = dataHex ? decode(dataHex) : null;
  if (!rec) return { found: true as const, valid: false, reason: "output 0 is not a Quorum record", status: res.status };
  const row = db.prepare("SELECT proposal_id FROM records WHERE tx_hash = ?").get(txHash) as { proposal_id: number } | undefined;
  const p = row ? q.proposal(row.proposal_id) : undefined;
  const expected = p ? proposalHash(p) : null;
  return {
    found: true as const,
    txStatus: res.status,
    record: rec,
    proposalId: row?.proposal_id ?? null,
    contentMatches: expected === rec.proposalHash,
    canonical: p ? canonicalJson(p) : null,
  };
}
