// Typed client for the Quorum server.

export interface ProposalView {
  id: number;
  title: string;
  summary: string;
  author: string;
  ask_ckb: number;
  link: string | null;
  created_at: number;
  passed_at: number | null;
  conviction: number;
  stakeCkb: number;
  threshold: number;
  requiredStakeCkb: number;
  progress: number;
  etaMs: number | null;
  supporters: number;
}

export interface HoldView {
  paymentHash: string;
  state: "open" | "held" | "cancelled" | "abandoned";
  heldAt: number | null;
  endedAt: number | null;
  endReason: string | null;
  tlcExpiry: number | null;
}

export interface BackingView {
  id: number;
  voterPubkey: string | null;
  amountCkb: number;
  state: "awaiting_payment" | "held" | "withdrawn" | "lapsed" | "failed";
  heldSince: number | null;
  heldMs: number;
  conviction: number;
  renewsAt: number | null;
  activeUntil: number | null;
  renewalPending: boolean;
  holds: HoldView[];
}

export interface ProposalDetail extends ProposalView {
  backings: BackingView[];
}

export interface BackResult {
  backingId: number;
  paymentHash: string;
  invoice: string;
  tlcExpiryMs: number;
}

export interface Renewal {
  backingId: number;
  proposalId: number;
  amountCkb: number;
  paymentHash: string;
  invoice: string;
  tlcExpiryMs: number;
}

export interface VoterBacking {
  id: number;
  proposal_id: number;
  proposal: string;
  amount_ckb: number;
  state: BackingView["state"];
  created_at: number;
  ended_at: number | null;
}

export interface PublicConfig {
  conviction: { halfLifeDays: number; timeScale: number; fundCkb: number; maxRatio: number };
  hold: { renewAfterMs: number; tlcExpiryMs: number; cancelMarginMs: number };
}

async function req<T>(path: string, body?: unknown): Promise<T> {
  const res = await fetch(path, body === undefined ? {} : {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json.error ?? res.statusText);
  return json as T;
}

export const api = {
  health: () => req<{ ok: boolean; hubPubkey: string; hubVersion: string }>("/api/health"),
  config: () => req<PublicConfig>("/api/config"),
  proposals: () => req<ProposalView[]>("/api/proposals"),
  proposal: (id: number) => req<ProposalDetail>(`/api/proposals/${id}`),
  createProposal: (p: { title: string; summary: string; author: string; askCkb: number; link?: string }) =>
    req<{ id: number }>("/api/proposals", p),
  back: (id: number, amountCkb: number) => req<BackResult>(`/api/proposals/${id}/back`, { amountCkb }),
  withdraw: (backingId: number) => req<{ ok: true }>(`/api/backings/${backingId}/withdraw`, {}),
  voterBackings: (pubkey: string) => req<VoterBacking[]>(`/api/voters/${pubkey}/backings`),
  renewals: (pubkey: string) => req<Renewal[]>(`/api/voters/${pubkey}/renewals`),
};
