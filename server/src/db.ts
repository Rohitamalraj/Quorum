// SQLite storage. A backing is one supporter's ongoing support for one proposal;
// it is carried by a chain of holds (one Fiber hold invoice each), renewed before expiry.
import { DatabaseSync } from "node:sqlite";
import { config } from "./config.ts";

export const db = new DatabaseSync(config.dbPath);
db.exec(`
PRAGMA journal_mode = WAL;
CREATE TABLE IF NOT EXISTS proposals (
  id          INTEGER PRIMARY KEY,
  title       TEXT NOT NULL,
  summary     TEXT NOT NULL,
  author      TEXT NOT NULL,
  ask_ckb     REAL NOT NULL,
  link        TEXT,
  created_at  INTEGER NOT NULL,
  passed_at   INTEGER
);
CREATE TABLE IF NOT EXISTS backings (
  id           INTEGER PRIMARY KEY,
  proposal_id  INTEGER NOT NULL REFERENCES proposals(id),
  voter_pubkey TEXT,             -- learned from the hub channel the TLC arrived on
  amount_ckb   REAL NOT NULL,
  state        TEXT NOT NULL,    -- awaiting_payment | held | withdrawn | lapsed | failed
  created_at   INTEGER NOT NULL,
  ended_at     INTEGER
);
CREATE TABLE IF NOT EXISTS holds (
  payment_hash   TEXT PRIMARY KEY,
  backing_id     INTEGER NOT NULL REFERENCES backings(id),
  invoice        TEXT NOT NULL,
  state          TEXT NOT NULL,  -- open | held | cancelled | abandoned
  created_at     INTEGER NOT NULL,
  held_at        INTEGER,
  tlc_expiry     INTEGER,        -- ms epoch, read from the hub's channel
  ended_at       INTEGER,
  end_reason     TEXT            -- withdraw | renewed | expiry_guard | unpaid
);
CREATE INDEX IF NOT EXISTS holds_backing ON holds(backing_id);
`);

export interface Proposal {
  id: number; title: string; summary: string; author: string;
  ask_ckb: number; link: string | null; created_at: number; passed_at: number | null;
}
export interface Backing {
  id: number; proposal_id: number; voter_pubkey: string | null; amount_ckb: number;
  state: string; created_at: number; ended_at: number | null;
}
export interface Hold {
  payment_hash: string; backing_id: number; invoice: string; state: string;
  created_at: number; held_at: number | null; tlc_expiry: number | null;
  ended_at: number | null; end_reason: string | null;
}

export const q = {
  proposals: () => db.prepare("SELECT * FROM proposals ORDER BY created_at DESC").all() as unknown as Proposal[],
  proposal: (id: number) => db.prepare("SELECT * FROM proposals WHERE id = ?").get(id) as unknown as Proposal | undefined,
  insertProposal: (p: Omit<Proposal, "id" | "passed_at">) =>
    Number(db.prepare("INSERT INTO proposals (title, summary, author, ask_ckb, link, created_at) VALUES (?,?,?,?,?,?)")
      .run(p.title, p.summary, p.author, p.ask_ckb, p.link, p.created_at).lastInsertRowid),
  markPassed: (id: number, at: number) => db.prepare("UPDATE proposals SET passed_at = ? WHERE id = ? AND passed_at IS NULL").run(at, id),

  backing: (id: number) => db.prepare("SELECT * FROM backings WHERE id = ?").get(id) as unknown as Backing | undefined,
  backingsFor: (proposalId: number) =>
    db.prepare("SELECT * FROM backings WHERE proposal_id = ? ORDER BY created_at").all(proposalId) as unknown as Backing[],
  backingsByVoter: (pubkey: string) =>
    db.prepare("SELECT * FROM backings WHERE voter_pubkey = ? ORDER BY created_at DESC").all(pubkey) as unknown as Backing[],
  insertBacking: (proposalId: number, amount: number, at: number) =>
    Number(db.prepare("INSERT INTO backings (proposal_id, amount_ckb, state, created_at) VALUES (?,?,'awaiting_payment',?)")
      .run(proposalId, amount, at).lastInsertRowid),
  setBacking: (id: number, state: string, endedAt: number | null = null) =>
    db.prepare("UPDATE backings SET state = ?, ended_at = COALESCE(?, ended_at) WHERE id = ?").run(state, endedAt, id),
  setBackingVoter: (id: number, pubkey: string) =>
    db.prepare("UPDATE backings SET voter_pubkey = COALESCE(voter_pubkey, ?) WHERE id = ?").run(pubkey, id),

  holdsFor: (backingId: number) =>
    db.prepare("SELECT * FROM holds WHERE backing_id = ? ORDER BY created_at").all(backingId) as unknown as Hold[],
  liveHolds: () => db.prepare("SELECT * FROM holds WHERE state IN ('open','held')").all() as unknown as Hold[],
  insertHold: (h: { payment_hash: string; backing_id: number; invoice: string; created_at: number }) =>
    db.prepare("INSERT INTO holds (payment_hash, backing_id, invoice, state, created_at) VALUES (?,?,?,'open',?)")
      .run(h.payment_hash, h.backing_id, h.invoice, h.created_at),
  markHeld: (hash: string, at: number, tlcExpiry: number | null) =>
    db.prepare("UPDATE holds SET state = 'held', held_at = ?, tlc_expiry = ? WHERE payment_hash = ?").run(at, tlcExpiry, hash),
  endHold: (hash: string, state: string, reason: string, at: number) =>
    db.prepare("UPDATE holds SET state = ?, end_reason = ?, ended_at = ? WHERE payment_hash = ?").run(state, reason, at, hash),

  /** Held intervals for every backing of a proposal, for conviction. */
  heldIntervals: (proposalId: number) =>
    db.prepare(`SELECT h.held_at AS "from", h.ended_at AS "to", b.amount_ckb AS amount, b.id AS backing_id
                FROM holds h JOIN backings b ON b.id = h.backing_id
                WHERE b.proposal_id = ? AND h.held_at IS NOT NULL`).all(proposalId) as unknown as
      { from: number; to: number | null; amount: number; backing_id: number }[],
};
