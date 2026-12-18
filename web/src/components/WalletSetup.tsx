"use client";
// Walks a new supporter from "no wallet" to "channel open to the hub".
import { useEffect, useState } from "react";
import type { BrowserWallet, SetupStep } from "@/lib/browserWallet";
import { ckb } from "@/lib/format";
import { useNow } from "@/lib/hooks";
import { useSyncExternalStore } from "react";
import { connectBus } from "@/lib/connectBus";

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
  const linked = useSyncExternalStore(connectBus.subscribe, connectBus.get, connectBus.get);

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
          Fund your channel
        </li>
        <li className={s.step === "opening_channel" ? "now" : ""}>Open a channel to the Quorum hub</li>
      </ol>

      {s.step === "starting" && <p className="muted">Starting your node…</p>}

      {s.step === "needs_funds" && (
        <>
          <p>
            Your channel to the hub holds <strong>{ckb(s.needCkb - 2)} CKB</strong> (plus a small fee). It is
            yours: closing the channel pays it back. Fund it from a CKB wallet you already use:
          </p>
          {linked.address ? (
            <p className="small">Connected {linked.name}. Approve the funding transaction when your wallet asks.</p>
          ) : (
            <button onClick={() => connectBus.open?.()}>Connect wallet</button>
          )}
          <p className="muted small">
            MetaMask, UniSat, UTXO Global and other CCC wallets work, on <strong>CKB testnet</strong>.
            Need testnet CKB? Use <a href="https://faucet.nervos.org" target="_blank" rel="noreferrer">the faucet</a>.
          </p>
          {s.error && <p className="error">Wallet funding failed: {s.error}</p>}
          <details className="small">
            <summary>No wallet? Fund this browser node directly</summary>
            <p>
              <button className="secondary small" disabled={asking} onClick={sponsor}>{asking ? "Sending…" : "Get testnet CKB from Quorum"}</button>
            </p>
            <p className="muted">
              Or send {ckb(s.needCkb)} CKB to <span className="mono">{s.address}</span> (it has {ckb(s.balanceCkb)}).
            </p>
          </details>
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
