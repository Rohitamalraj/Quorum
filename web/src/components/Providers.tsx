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
import dynamic from "next/dynamic";
import { useSyncExternalStore } from "react";
import { connectBus } from "@/lib/connectBus";

// The connector is web components that need the browser: client only.
const ConnectWallet = dynamic(() => import("@/components/ConnectWallet"), {
  ssr: false, loading: () => null,
});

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
          <Link href="/" className="brand" aria-label="Quorum home">
            <Logo /> Quorum
          </Link>
          <Suspense fallback={<NavLinks path={null} />}>
            <ActiveNav />
          </Suspense>
          <Suspense fallback={null}><OffLanding>
          <div className="wallet" title={`${wallet.label}${info ? ` · ${ckb(info.availableCkb)} CKB free · ${ckb(info.heldCkb)} held` : ""}`}>
            {info ? (
              <>
                <span className="dot ok" />
                <span>{ckb(info.availableCkb)} CKB</span>
                <span className="muted hide-sm">{shortKey(info.pubkey)}</span>
              </>
            ) : (
              <>
                <span className="dot bad" />
                <span className="muted">{error ? "Wallet offline" : "Connecting…"}</span>
              </>
            )}
          </div>
          <WalletButton />
          </OffLanding></Suspense>
          <Link href="/proposals" className="pill small">Back a proposal</Link>
        </header>

        {wallet instanceof BrowserWallet && (
          <Suspense fallback={null}><SetupOffLanding wallet={wallet} /></Suspense>
        )}

        {wallet.kind === "dev" && (
          <div className="banner">
            Testnet demo. Using a <strong>dev wallet</strong>: a real Fiber node run beside the hub, not
            yet a node in your browser. Every hold below is a real Fiber payment on CKB testnet.
            {lastRenewal && <> · last auto-renewal {new Date(lastRenewal).toLocaleTimeString()}</>}
          </div>
        )}

        {/* Outside the header: its blur would trap the connector's full-screen dialog. */}
        {chosen && <ConnectWallet wallet={chosen} />}

        <main>{children}</main>

        <footer className="foot">
          <div className="foot-brand">
            <Logo />
            <p>Conviction voting on Fiber.</p>
            <p className="foot-fine">
              Backing puts a refundable hold on CKB in your own Fiber channel. Holds have no
              preimage, so they can only ever be refunded. CKB testnet · not audited.
            </p>
          </div>
          <div>
            <h4>Product</h4>
            <Link href="/proposals">Proposals</Link>
            <Link href="/me">My backings</Link>
            <Link href="/how">How it works</Link>
          </div>
          <div>
            <h4>Built on</h4>
            <a href="https://github.com/nervosnetwork/fiber">Fiber Network</a>
            <a href="https://www.nervos.org">Nervos CKB</a>
            <a href="https://pudge.explorer.nervos.org">Testnet explorer</a>
          </div>
          <div>
            <h4>Project</h4>
            <a href="https://github.com/Rohitamalraj/Quorum">Source code</a>
            <a href="https://faucet.nervos.org">Testnet faucet</a>
          </div>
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
      <Link href="/proposals" className={path === "/proposals" || path?.startsWith("/p/") ? "on" : ""}>Proposals</Link>
      <Link href="/me" className={path === "/me" ? "on" : ""}>My backings</Link>
      <Link href="/how" className={path === "/how" ? "on" : ""}>How it works</Link>
    </nav>
  );
}

/** Two overlapping discs: two supporters forming a quorum. */
function Logo() {
  return (
    <svg className="logo" viewBox="0 0 34 20" width="30" height="18" aria-hidden>
      <circle cx="10" cy="10" r="9" fill="currentColor" />
      <circle cx="24" cy="10" r="9" fill="none" stroke="currentColor" strokeWidth="2.4" />
    </svg>
  );
}

/** The landing page sells; wallet details appear once the visitor goes into the app. */
function OffLanding({ children }: { children: ReactNode }) {
  return usePathname() === "/" ? null : children;
}
function SetupOffLanding({ wallet }: { wallet: BrowserWallet }) {
  return <OffLanding><WalletSetup wallet={wallet} /></OffLanding>;
}

/** Header button; the CCC connector itself lives in ConnectWallet. */
function WalletButton() {
  const s = useSyncExternalStore(connectBus.subscribe, connectBus.get, connectBus.get);
  const open = () => connectBus.open?.();
  if (!s.address) return <button className="pill small secondary" onClick={open}>Connect wallet</button>;
  return (
    <button className="pill small secondary" onClick={open} title={`${s.name}: ${s.address}`}>
      {s.address.slice(0, 7)}…{s.address.slice(-4)}
      {s.balanceCkb != null && <span className="muted hide-sm"> · {ckb(s.balanceCkb)} CKB</span>}
    </button>
  );
}
