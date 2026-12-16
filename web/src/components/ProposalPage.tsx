"use client";
import { useState } from "react";
import { api, type BackingView } from "@/lib/api";
import { usePoll, useNow } from "@/lib/hooks";
import { ckb, duration, shortKey } from "@/lib/format";
import { ConvictionBar } from "@/components/ConvictionBar";
import type { Wallet, WalletInfo } from "@/lib/wallet";

const STATE_LABEL: Record<BackingView["state"], string> = {
  awaiting_payment: "Opening hold…",
  held: "Held",
  withdrawn: "Withdrawn · refunded",
  lapsed: "Lapsed · refunded",
  failed: "Not paid",
};

export function ProposalPage({ id, wallet, walletInfo, onPaid }: {
  id: number; wallet: Wallet; walletInfo: WalletInfo | null; onPaid: () => void;
}) {
  const { data: p, error, refresh } = usePoll(() => api.proposal(id), 1500, [id]);
  const now = useNow();
  const [amount, setAmount] = useState("10");
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  if (error) return <p className="error">{error}</p>;
  if (!p) return <p className="muted">Loading…</p>;

  const mine = p.backings.filter((b) => walletInfo && b.voterPubkey === walletInfo.pubkey && b.state === "held");
  const live = p.backings.filter((b) => b.state === "held").sort((a, b) => b.conviction - a.conviction);
  const past = p.backings.filter((b) => b.state === "withdrawn" || b.state === "lapsed");

  async function doBack() {
    const amt = Number(amount);
    if (!(amt > 0)) return setMsg("Enter an amount above zero.");
    setMsg(null);
    try {
      setBusy("Opening a hold invoice…");
      const res = await api.back(id, amt);
      setBusy("Your node is placing the hold…");
      await wallet.payHold(res.invoice, res.tlcExpiryMs);
      for (let i = 0; i < 30; i++) {
        const d = await api.proposal(id);
        if (d.backings.find((b) => b.id === res.backingId)?.state === "held") break;
        await new Promise((r) => setTimeout(r, 1000));
      }
      setMsg(`Backing ${ckb(amt)} CKB. It's held in your channel, not spent.`);
      onPaid();
      refresh();
    } catch (e) {
      setMsg(`Couldn't back: ${(e as Error).message}`);
    } finally {
      setBusy(null);
    }
  }

  async function doWithdraw(b: BackingView) {
    setBusy("Withdrawing…");
    const t0 = performance.now();
    try {
      await api.withdraw(b.id);
      const ms = Math.round(performance.now() - t0);
      setMsg(`Withdrawn. ${ckb(b.amountCkb)} CKB is back in your channel (${ms} ms, no fee).`);
      onPaid();
      refresh();
    } catch (e) {
      setMsg(`Couldn't withdraw: ${(e as Error).message}`);
    } finally {
      setBusy(null);
    }
  }

  return (
    <section className="detail">
      <a href="/" className="back">← All proposals</a>
      <div className="detail-head">
        <h1>{p.title}</h1>
        {p.passed_at && <span className="badge passed">Passed {new Date(p.passed_at).toLocaleDateString()}</span>}
      </div>
      <p className="byline">
        by {p.author} · asks <strong>{ckb(p.ask_ckb)} CKB</strong>
        {p.link && <> · <a href={p.link} target="_blank" rel="noreferrer">discussion ↗</a></>}
      </p>
      <p className="summary">{p.summary}</p>

      <div className="panel">
        <ConvictionBar p={p} large />
        <div className="stats">
          <span><strong>{ckb(p.stakeCkb)}</strong> CKB held now</span>
          <span><strong>{p.supporters}</strong> supporters</span>
          <span title="Support needed, held steadily, for conviction to reach the threshold">
            needs <strong>{ckb(p.requiredStakeCkb)}</strong> CKB held steadily
          </span>
        </div>
      </div>

      <div className="grid2">
        <div className="panel">
          <h3>Back this proposal</h3>
          {mine.length > 0 ? (
            mine.map((b) => (
              <div key={b.id} className="mine">
                <p>
                  You're backing with <strong>{ckb(b.amountCkb)} CKB</strong>, held for{" "}
                  {duration(now - (b.heldSince ?? now))}.
                </p>
                <p className="muted small">
                  {b.renewalPending
                    ? "Renewing your hold now…"
                    : b.renewsAt && `Auto-renews in ${duration(b.renewsAt - now)}. Keep Quorum open or come back before then.`}
                </p>
                <button className="secondary" disabled={!!busy} onClick={() => doWithdraw(b)}>
                  Withdraw: get it back now
                </button>
              </div>
            ))
          ) : (
            <>
              <label className="amount">
                <input type="number" min="0" step="any" value={amount} onChange={(e) => setAmount(e.target.value)} />
                <span>CKB</span>
              </label>
              <button disabled={!!busy || !walletInfo?.channelReady} onClick={doBack}>
                Back it
              </button>
              <p className="muted small">
                Held in your Fiber channel, never spent. Withdraw any time for a full, instant refund.
              </p>
            </>
          )}
          {busy && <p className="status">{busy}</p>}
          {msg && <p className="status">{msg}</p>}
        </div>

        <div className="panel">
          <h3>Supporters</h3>
          {live.length === 0 && <p className="muted">Nobody yet. Be the first.</p>}
          <table className="supporters">
            <tbody>
              {live.map((b) => (
                <tr key={b.id}>
                  <td className="mono">{shortKey(b.voterPubkey)}</td>
                  <td>{ckb(b.amountCkb)} CKB</td>
                  <td className="muted">{duration(b.heldMs)}</td>
                  <td className="conv">{ckb(b.conviction)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {past.length > 0 && (
            <p className="muted small">{past.length} earlier backing{past.length > 1 ? "s" : ""}, all refunded.</p>
          )}
          {live.length > 0 && (
            <p className="muted small">Last column: conviction each supporter has built (CKB-days).</p>
          )}
        </div>
      </div>
      {past.length > 0 && <p className="muted small">States: {past.map((b) => STATE_LABEL[b.state]).join(", ")}</p>}
    </section>
  );
}
