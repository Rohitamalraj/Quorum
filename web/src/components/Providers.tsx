"use client";
// App shell: header, wallet connection and the background auto-renewer.
import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, Suspense, useContext, useEffect, useState, type ReactNode } from "react";
import { DevWallet, type Wallet, type WalletInfo } from "@/lib/wallet";
import { BrowserWallet } from "@/lib/browserWallet";
import { useAutoRenew, usePoll } from "@/lib/hooks";
import { ckb, shortKey } from "@/lib/format";
import { WalletSetup } from "@/components/WalletSetup";

/**
 * One wallet per page. Created once at module level: React StrictMode runs effects twice,
 * and two Fiber nodes with the same key fight over the hub session.
 */
let pageWallet: Wallet | null = null;
function getPageWallet(): Wallet {
  if (!pageWallet) {
    const dev = new URLSearchParams(location.search).get("wallet") === "dev";
    if (dev) {
      pageWallet = new DevWallet();
    } else {
      const w = new BrowserWallet();
      void w.start();
      pageWallet = w;
    }
  }
  return pageWallet;
}

/** Browser wallet by default; `?wallet=dev` uses the server-side test node instead. */
function useChosenWallet(): Wallet | null {
  const [wallet, setWallet] = useState<Wallet | null>(null);
  useEffect(() => setWallet(getPageWallet()), []);
  return wallet;
}

interface WalletCtx {
  wallet: Wallet;
  info: WalletInfo | null;
  refresh: () => void;
}
const Ctx = createContext<WalletCtx | null>(null);
export const useWallet = (): WalletCtx => {
  const c = useContext(Ctx);
  if (!c) throw new Error("useWallet outside Providers");
  return c;
};

export function Providers({ children }: { children: ReactNode }) {
  const chosen = useChosenWallet();
  const wallet: Wallet = chosen ?? PENDING;
  const { data: info, error, refresh } = usePoll(() => wallet.info(), 4000, [wallet]);
  const lastRenewal = useAutoRenew(wallet, info);

  return (
    <Ctx.Provider value={{ wallet, info, refresh }}>
      <div className="shell">
        <header className="top">
          <Link href="/" className="brand">
            <span className="mark" aria-hidden>◐</span> Quorum
          </Link>
          <Suspense fallback={<NavLinks path={null} />}>
            <ActiveNav />
          </Suspense>
          <div className="wallet" title={wallet.label}>
            {info ? (
              <>
                <span className="dot ok" />
                <span className="mono">{shortKey(info.pubkey)}</span>
                <span className="muted">{ckb(info.availableCkb)} CKB free · {ckb(info.heldCkb)} held</span>
              </>
            ) : (
              <>
                <span className="dot bad" />
                <span className="muted">{error ? "Wallet offline" : "Connecting…"}</span>
              </>
            )}
          </div>
        </header>

        {wallet instanceof BrowserWallet && <WalletSetup wallet={wallet} />}

        {wallet.kind === "dev" && (
          <div className="banner">
            Testnet demo. Using a <strong>dev wallet</strong>: a real Fiber node run beside the hub, not
            yet a node in your browser. Every hold below is a real Fiber payment on CKB testnet.
            {lastRenewal && <> · last auto-renewal {new Date(lastRenewal).toLocaleTimeString()}</>}
          </div>
        )}

        <main>{children}</main>

        <footer>
          Backing a proposal puts a refundable hold on CKB in your Fiber channel. Nothing is spent:
          Quorum&apos;s holds have no preimage, so they can only ever be refunded.
        </footer>
      </div>
    </Ctx.Provider>
  );
}

/** Placeholder until the client picks a wallet. */
const PENDING: Wallet = {
  kind: "browser",
  label: "Starting…",
  info: () => Promise.reject(new Error("starting")),
  payHold: () => Promise.reject(new Error("wallet starting")),
};

function ActiveNav() {
  return <NavLinks path={usePathname()} />;
}

function NavLinks({ path }: { path: string | null }) {
  return (
    <nav>
      <Link href="/" className={path === "/" ? "on" : ""}>Proposals</Link>
      <Link href="/me" className={path === "/me" ? "on" : ""}>My backings</Link>
      <Link href="/how" className={path === "/how" ? "on" : ""}>How it works</Link>
    </nav>
  );
}
