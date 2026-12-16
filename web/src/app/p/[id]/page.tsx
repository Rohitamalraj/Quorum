"use client";
import { Suspense, use } from "react";
import { ProposalPage } from "@/components/ProposalPage";
import { useWallet } from "@/components/Providers";

export default function Page({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<p className="muted">Loading…</p>}>
      <Proposal params={params} />
    </Suspense>
  );
}

function Proposal({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { wallet, info, refresh } = useWallet();
  return <ProposalPage id={Number(id)} wallet={wallet} walletInfo={info} onPaid={refresh} />;
}
