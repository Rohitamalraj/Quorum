"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import type { Wallet, WalletInfo } from "@/lib/wallet";

/** Poll an async source; returns latest value, error and a manual refresh. */
export function usePoll<T>(fn: () => Promise<T>, ms: number, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fnRef = useRef(fn);
  fnRef.current = fn;
  const refresh = useCallback(async () => {
    try {
      setData(await fnRef.current());
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);
  useEffect(() => {
    refresh();
    const t = setInterval(refresh, ms);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ms, refresh, ...deps]);
  return { data, error, refresh };
}

/** Re-render every `ms` so relative times tick. */
export function useNow(ms = 1000) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}

/**
 * Keeps backings alive: pays any renewal hold the hub has opened for this voter.
 * Renewals keep each TLC far from expiry, so a supporter's channel is never force-closed.
 */
export function useAutoRenew(wallet: Wallet, info: WalletInfo | null) {
  const paying = useRef(new Set<string>());
  const [lastRenewal, setLastRenewal] = useState<number | null>(null);
  useEffect(() => {
    if (!info?.pubkey) return;
    const run = async () => {
      const due = await api.renewals(info.pubkey).catch(() => []);
      for (const r of due) {
        if (paying.current.has(r.paymentHash)) continue;
        paying.current.add(r.paymentHash);
        try {
          await wallet.payHold(r.invoice, r.tlcExpiryMs);
          setLastRenewal(Date.now());
        } catch (e) {
          console.warn("renewal failed", e);
          paying.current.delete(r.paymentHash);
        }
      }
    };
    run();
    const t = setInterval(run, 10_000);
    return () => clearInterval(t);
  }, [wallet, info?.pubkey]);
  return lastRenewal;
}
