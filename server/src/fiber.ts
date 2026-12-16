// Minimal JSON-RPC client for a Fiber node.

let nextId = 0;

export async function rpc<T = any>(url: string, method: string, params?: object): Promise<T> {
  const res = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ id: ++nextId, jsonrpc: "2.0", method, params: params ? [params] : [] }),
  });
  const body = await res.json();
  if (body.error) throw new FiberError(method, body.error);
  return body.result as T;
}

export class FiberError extends Error {
  readonly rpcError: unknown;
  constructor(method: string, rpcError: unknown) {
    super(`${method}: ${JSON.stringify(rpcError)}`);
    this.rpcError = rpcError;
  }
}

export const hex = (n: bigint | number): string => "0x" + BigInt(n).toString(16);
export const SHANNONS_PER_CKB = 100_000_000;
export const ckbToShannons = (ckb: number): bigint => BigInt(Math.round(ckb * SHANNONS_PER_CKB));
export const shannonsToCkb = (h: string | bigint): number => Number(BigInt(h)) / SHANNONS_PER_CKB;

export type InvoiceStatus = "Open" | "Cancelled" | "Expired" | "Received" | "Paid";

export interface PendingTlc {
  id: string;
  amount: string;
  payment_hash: string;
  expiry: string;
  status: Record<string, string>;
}
export interface Channel {
  channel_id: string;
  pubkey: string;
  state: { state_name: string };
  local_balance: string;
  remote_balance: string;
  offered_tlc_balance: string;
  received_tlc_balance: string;
  pending_tlcs: PendingTlc[];
}

/** A TLC that has been removed but still listed by the node. */
export const isRemovedTlc = (t: PendingTlc): boolean => JSON.stringify(t.status).includes("RemoveAckConfirmed");
