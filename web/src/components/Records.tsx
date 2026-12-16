"use client";
// Permanent CKB L1 records of this proposal: list, write a snapshot, verify from chain.
import { useState } from "react";
import { usePoll } from "@/lib/hooks";

interface Rec {
  txHash: string;
  status: "passed" | "snapshot";
  createdAt: number;
  conviction: number;
  threshold: number;
  stakeCkb: number;
  supporters: number;
  proposalHash: string;
}
interface Verified {
  found: boolean;
  txStatus?: string;
  contentMatches?: boolean;
  reason?: string;
  record?: Rec;
}

const EXPLORER = "https://testnet.explorer.nervos.org/transaction/";

export function Records({ proposalId }: { proposalId: number }) {
  const { data, refresh } = usePoll<Rec[]>(
    () => fetch(`/api/proposals/${proposalId}/records`).then((r) => r.json()), 10_000, [proposalId]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [checks, setChecks] = useState<Record<string, Verified | "checking">>({});

  async function snapshot() {
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch(`/api/proposals/${proposalId}/records`, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error);
      setMsg(`Written to CKB in a ${j.capacityCkb} CKB cell. It confirms in about a minute.`);
      refresh();
    } catch (e) {
      setMsg(`Couldn't record: ${(e as Error).message}`);
    } finally {
      setBusy(false);
    }
  }

  async function check(tx: string) {
    setChecks((c) => ({ ...c, [tx]: "checking" }));
    const v = (await fetch(`/api/records/${tx}/verify`).then((r) => r.json())) as Verified;
    setChecks((c) => ({ ...c, [tx]: v }));
  }

  return (
    <div className="panel records">
      <div className="records-head">
        <h3>On-chain record</h3>
        <button className="secondary small" disabled={busy} onClick={snapshot}>
          {busy ? "Writing…" : "Record a snapshot on CKB"}
        </button>
      </div>
      <p className="muted small">
        When a proposal passes, Quorum writes a cell to CKB L1 with a hash of the proposal&apos;s exact text and its
        final conviction. Anyone can read it back from chain; it doesn&apos;t depend on Quorum&apos;s database.
      </p>
      {msg && <p className="status">{msg}</p>}
      {data?.length === 0 && <p className="muted small">No records yet.</p>}
      <table className="data-table">
        <tbody>
          {data?.map((r) => {
            const c = checks[r.txHash];
            return (
              <tr key={r.txHash}>
                <td><span className={`badge ${r.status === "passed" ? "passed" : "snap"}`}>{r.status === "passed" ? "Passed" : "Snapshot"}</span></td>
                <td>{new Date(r.createdAt).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}</td>
                <td>{r.conviction.toFixed(1)} / {r.threshold.toFixed(0)} CKB-days · {r.supporters} supporter{r.supporters === 1 ? "" : "s"}</td>
                <td><a className="mono" href={EXPLORER + r.txHash} target="_blank" rel="noreferrer">{r.txHash.slice(0, 10)}… ↗</a></td>
                <td className="verify">
                  {c === undefined && <button className="linkish" onClick={() => check(r.txHash)}>Verify</button>}
                  {c === "checking" && <span className="muted">Reading chain…</span>}
                  {c && c !== "checking" && (
                    !c.found ? <span className="error">Not on chain yet</span>
                    : c.contentMatches ? <span className="ok">✓ {c.txStatus}, content matches</span>
                    : <span className="error">✗ {c.reason ?? "content does not match"}</span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
