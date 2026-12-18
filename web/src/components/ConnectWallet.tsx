"use client";
// "Connect wallet": fund the channel from an existing CKB wallet via the CCC connector.
import { ccc } from "@ckb-ccc/connector-react";
import { useEffect, useMemo, useRef } from "react";
import type { BrowserWallet } from "@/lib/browserWallet";

export default function ConnectWallet({ wallet }: { wallet: BrowserWallet }) {
  const client = useMemo(() => new ccc.ClientPublicTestnet(), []);
  return (
    <ccc.Provider
      defaultClient={client}
      clientOptions={[{ name: "CKB Testnet", client }]}
      name="Quorum"
      // JoyID signs in a popup that talks back through window.opener. This page must be
      // cross-origin isolated for the in-browser Fiber node, which cuts that link.
      signerFilter={async (_info, w) => !/joy\s*id/i.test(w.name)}
    >
      <Inner wallet={wallet} />
    </ccc.Provider>
  );
}

function Inner({ wallet }: { wallet: BrowserWallet }) {
  const { open, wallet: w, disconnect } = ccc.useCcc();
  const signer = ccc.useSigner();
  const sent = useRef<unknown>(null);
  useEffect(() => {
    if (signer && sent.current !== signer) {
      sent.current = signer;
      wallet.fundWith(signer);
    }
  }, [signer, wallet]);

  return signer ? (
    <p className="small">
      Connected {w?.name}. Approve the funding transaction when your wallet asks.{" "}
      <button className="secondary small" onClick={() => { sent.current = null; disconnect(); }}>Disconnect</button>
    </p>
  ) : (
    <button onClick={open}>Connect wallet</button>
  );
}
