"use client";
// Walks a new supporter from "no wallet" to "channel open to the hub".
import { useEffect, useState } from "react";
import type { BrowserWallet, SetupStep } from "@/lib/browserWallet";
import { ckb } from "@/lib/format";
import { useNow } from "@/lib/hooks";

export function WalletSetup({ wallet }: { wallet: BrowserWallet }) {
  const [s, setS] = useState<SetupStep>(wallet.state);
  const [asking, setAsking] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => wallet.onState(setS), [wallet]);
  // When the channel step began, to show how long the on-chain confirmation has taken.
  const [openedAt, setOpenedAt] = useState<number | null>(null);
  useEffect(() => {
    if (s.step === "opening_channel") setOpenedAt((t) => t ?? Date.now());
    else setOpenedAt(null);
  }, [s.step]);
  const now = useNow(1000);

  if (s.step === "ready") return null;

  async function sponsor() {
    setAsking(true);
    setErr(null);
    try {
      await wallet.requestSponsor();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setAsking(false);
    }
  }

  return (
    <div className="setup panel">
      <h3>Set up your Quorum wallet</h3>
      <ol className="steps">
        <li className={s.step === "starting" ? "now" : "done"}>Start a Fiber node in this browser</li>
        <li className={s.step === "needs_funds" || s.step === "funding" ? "now" : s.step === "opening_channel" ? "done" : ""}>
          Get testnet CKB
        </li>
        <li className={s.step === "opening_channel" ? "now" : ""}>Open a channel to the Quorum hub</li>
      </ol>

      {s.step === "starting" && <p className="muted">Starting your node…</p>}

      {s.step === "needs_funds" && (
        <>
          <p>
            A channel locks about 100 CKB as a one-time reserve, so your node needs{" "}
            <strong>{ckb(s.needCkb)} CKB</strong> on testnet. It has {ckb(s.balanceCkb)}.
          </p>
          <button disabled={asking} onClick={sponsor}>{asking ? "Sending…" : "Get testnet CKB from Quorum"}</button>
          <p className="muted small">
            Testnet only. Or send CKB from <a href="https://faucet.nervos.org" target="_blank" rel="noreferrer">the faucet</a> to{" "}
            <span className="mono">{s.address}</span>
          </p>
        </>
      )}

      {s.step === "funding" && (
        <p className="muted">
          Sent. Waiting for the transaction to confirm (usually under a minute):{" "}
          <a className="mono" href={`https://testnet.explorer.nervos.org/transaction/${s.txHash}`} target="_blank" rel="noreferrer">
            {s.txHash.slice(0, 12)}…
          </a>
        </p>
      )}

      {s.step === "opening_channel" && (
        <>
          <p className="muted">{s.detail}</p>
          <p className="small">
            Opening a channel puts a funding transaction on CKB and waits for it to be confirmed.
            This usually takes <strong>3–6 minutes</strong>. Keep this tab open; you can browse proposals meanwhile.
            {openedAt && <span className="muted"> · {elapsed(now - openedAt)} so far</span>}
          </p>
        </>
      )}
      {s.step === "error" && (
        <>
          <p className="error">Wallet error: {s.message}</p>
          <button className="secondary small" onClick={() => location.reload()}>Retry</button>
        </>
      )}
      {err && <p className="error">{err}</p>}
    </div>
  );
}

function elapsed(ms: number): string {
  const sec = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;
}
