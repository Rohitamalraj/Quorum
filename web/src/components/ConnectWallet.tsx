"use client";
// Header "Connect wallet": a CKB wallet via the CCC connector. While the browser node still
// needs a channel, the connected wallet pays for it (external funding).
import { ccc } from "@ckb-ccc/connector-react";
import { useEffect, useMemo, useRef } from "react";
import type { Wallet } from "@/lib/wallet";
import { BrowserWallet } from "@/lib/browserWallet";
import { connectBus } from "@/lib/connectBus";

export default function ConnectWallet({ wallet }: { wallet: Wallet }) {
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

function Inner({ wallet }: { wallet: Wallet }) {
  const { open, wallet: w } = ccc.useCcc();
  const signer = ccc.useSigner();
  const sent = useRef<unknown>(null);

  useEffect(() => { connectBus.open = open; return () => { connectBus.open = null; }; }, [open]);

  useEffect(() => {
    if (!signer) { connectBus.set({ name: null, address: null }); sent.current = null; return; }
    let live = true;
    (async () => {
      const a = await signer.getRecommendedAddress();
      if (!live) return;
      connectBus.set({ name: w?.name ?? "wallet", address: a });
      const b = Number(await signer.getBalance()) / 1e8;
      if (live) connectBus.set({ name: w?.name ?? "wallet", address: a, balanceCkb: b });
    })().catch(() => {});
    // Used only if the browser node still has no channel.
    if (wallet instanceof BrowserWallet && sent.current !== signer) {
      sent.current = signer;
      wallet.fundWith(signer);
    }
    return () => { live = false; };
  }, [signer, wallet, w]);

  return null; // the header button (WalletButton) reads connectBus
}

