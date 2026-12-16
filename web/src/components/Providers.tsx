"use client";
// App shell: header, wallet connection and the background auto-renewer.
import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, Suspense, useContext, useMemo, type ReactNode } from "react";
import { DevWallet, type Wallet, type WalletInfo } from "@/lib/wallet";
import { useAutoRenew, usePoll } from "@/lib/hooks";
import { ckb, shortKey } from "@/lib/format";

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
  const wallet: Wallet = useMemo(() => new DevWallet(), []);
  const { data: info, error, refresh } = usePoll(() => wallet.info(), 4000);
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

function ActiveNav() {
  return <NavLinks path={usePathname()} />;
}

function NavLinks({ path }: { path: string | null }) {
  return (
    <nav>
      <Link href="/" className={path === "/" ? "on" : ""}>Proposals</Link>
      <Link href="/me" className={path === "/me" ? "on" : ""}>My backings</Link>
    </nav>
  );
}
