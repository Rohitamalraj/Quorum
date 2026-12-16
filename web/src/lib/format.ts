export function ckb(n: number): string {
  if (n === 0) return "0";
  if (n < 0.001) return n.toExponential(1);
  // Fixed locale: server and browser must render identical text (hydration).
  return n.toLocaleString("en-US", { maximumFractionDigits: n < 10 ? 2 : 0 });
}

export function duration(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  if (h < 48) return `${h}h ${m % 60}m`;
  return `${Math.floor(h / 24)}d ${h % 24}h`;
}

export const shortKey = (k: string | null) => (k ? `${k.slice(0, 6)}…${k.slice(-4)}` : "—");
