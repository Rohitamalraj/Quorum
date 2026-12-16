import { test } from "node:test";
import assert from "node:assert/strict";
process.env.DB_PATH = ":memory:";
const { encode, decode, proposalHash, canonicalJson } = await import("../src/records.ts");

const p = { id: 1, title: "T", summary: "S", author: "a", ask_ckb: 100, link: null, created_at: 1, passed_at: null };

test("record encodes to 74 bytes and round-trips", () => {
  const r = { status: 1, proposalHash: proposalHash(p), at: 1_765_000_000_000, conviction: 316.123,
              threshold: 316.0, stakeCkb: 100.5, supporters: 3 };
  const bytes = encode(r);
  assert.equal(bytes.length, 74);
  const hex = "0x" + Buffer.from(bytes).toString("hex");
  assert.deepEqual(decode(hex), r);
});

test("decode rejects non-Quorum data", () => {
  assert.equal(decode("0x" + "00".repeat(74)), null);
  assert.equal(decode("0x1234"), null);
});

test("any content change changes the proposal hash; passed_at does not", () => {
  assert.notEqual(proposalHash(p), proposalHash({ ...p, summary: "S." }));
  assert.equal(proposalHash(p), proposalHash({ ...p, passed_at: 5 }));
  assert.ok(canonicalJson(p).startsWith('{"id":1,"title":"T"'));
});
