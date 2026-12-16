// The supporter's Fiber wallet. Quorum only needs two things from it: who you are
// (your node's pubkey) and paying a hold invoice with a short TLC expiry.

export interface WalletInfo {
  pubkey: string;
  /** CKB spendable in the channel to the Quorum hub. */
  availableCkb: number;
  /** CKB currently held in open backings. */
  heldCkb: number;
  channelReady: boolean;
}

export interface Wallet {
  readonly kind: "dev" | "browser";
  readonly label: string;
  info(): Promise<WalletInfo>;
  /** Pay a Quorum hold invoice. The money is held, not sent. */
  payHold(invoice: string, tlcExpiryMs: number): Promise<void>;
}

interface RawChannel {
  state: { state_name: string };
  local_balance: string;
  offered_tlc_balance: string;
}

const toCkb = (h: string) => Number(BigInt(h)) / 1e8;

/**
 * Dev wallet: a native Fiber node run alongside the hub, reached through the server.
 * Payments are real Fiber holds; what's mocked is that the wallet isn't in your browser.
 */
export class DevWallet implements Wallet {
  readonly kind = "dev" as const;
  readonly label = "Dev wallet (server-side test node)";

  async info(): Promise<WalletInfo> {
    const res = await fetch("/api/dev/voter");
    if (!res.ok) throw new Error("dev voter node unreachable");
    const v = (await res.json()) as { pubkey: string; channels: RawChannel[] };
    const ch = v.channels.find((c) => c.state.state_name === "ChannelReady");
    return {
      pubkey: v.pubkey,
      availableCkb: ch ? toCkb(ch.local_balance) - toCkb(ch.offered_tlc_balance) : 0,
      heldCkb: ch ? toCkb(ch.offered_tlc_balance) : 0,
      channelReady: !!ch,
    };
  }

  async payHold(invoice: string, tlcExpiryMs: number): Promise<void> {
    const res = await fetch("/api/dev/voter/pay", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ invoice, tlcExpiryMs }),
    });
    if (!res.ok) throw new Error((await res.json()).error ?? "payment failed");
  }
}
