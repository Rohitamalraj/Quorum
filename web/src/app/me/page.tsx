"use client";
import { MyBackings } from "@/components/MyBackings";
import { useWallet } from "@/components/Providers";

export default function Page() {
  const { info, refresh } = useWallet();
  return <MyBackings walletInfo={info} onChange={refresh} />;
}
