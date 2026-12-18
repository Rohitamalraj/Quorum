"use client";
// A Fiber node running in this browser tab (WASM), connected straight to the Quorum hub.
// Keys live in localStorage: acceptable for a testnet demo, NOT for real funds.
import type { Wallet, WalletInfo } from "./wallet";

type FiberNode = import("@nervosnetwork/fiber-js").Fiber;
type Signer = import("@ckb-ccc/core").ccc.Signer;

const KEY_STORE = "quorum.testnet.keys.v1";
const hexOf = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
const bytesOf = (h: string) => Uint8Array.from(h.match(/../g)!.map((x) => parseInt(x, 16)));
const toCkb = (h: string) => Number(BigInt(h)) / 1e8;
const hex = (n: bigint | number): `0x${string}` => `0x${BigInt(n).toString(16)}`;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export type SetupStep =
  | { step: "starting" }
  | { step: "needs_funds"; address: string; balanceCkb: number; needCkb: number; error?: string }
  | { step: "funding"; address: string; txHash: string }
  | { step: "opening_channel"; detail: string }
  | { step: "ready" }
  | { step: "error"; message: string };

interface Hub { pubkey: string; wsAddr: string; tlcExpiryMs: number; channelCkb: number; ckbRpc: string }
interface RawChannel {
  pubkey: string;
  state: { state_name: string };
  local_balance: string;
  offered_tlc_balance: string;
}

export class BrowserWallet implements Wallet {
  readonly kind = "browser" as const;
  readonly label = "Fiber node in this browser (testnet)";
  private fiber: FiberNode | null = null;
  private hub: Hub | null = null;
  private pubkey = "";
  private address = "";
  private listeners = new Set<(s: SetupStep) => void>();
  /** Where start() is, so an error says which phase failed. */
  private phase = "init";
  /** A connected CKB wallet (JoyID, MetaMask, …) the user chose to fund the channel with. */
  private externalSigner: Signer | null = null;
  state: SetupStep = { step: "starting" };

  onState(fn: (s: SetupStep) => void) {
    this.listeners.add(fn);
    fn(this.state);
    return () => void this.listeners.delete(fn);
  }
  private set(s: SetupStep) {
    this.state = s;
    this.listeners.forEach((f) => f(s));
  }

  /** Start the node, connect to the hub and, if needed, fund and open a channel. */
  async start() {
    try {
      // One node per key: a second tab would fight the first over the hub session and IndexedDB.
      const gotLock = await new Promise<boolean>((resolve) => {
        navigator.locks.request("quorum-wallet", { ifAvailable: true }, (lock) => {
          resolve(!!lock);
          return lock ? new Promise<void>(() => {}) : undefined; // hold until the tab closes
        });
      });
      if (!gotLock) throw new Error("Quorum is already open in another tab. Close it, then retry here.");
      if (!crossOriginIsolated) throw new Error("page is not cross-origin isolated (COOP/COEP headers missing)");
      this.phase = "hub info";
      this.hub = await (await fetch("/api/hub")).json();
      const keys = this.keys();
      const { Fiber } = await import("@nervosnetwork/fiber-js");
      const { parseDocument } = await import("yaml");
      const fiber = new Fiber();
      const cfg = parseDocument(fiber.getDefaultConfig("testnet", this.hub!.ckbRpc), { schema: "failsafe" });
      cfg.setIn(["fiber", "bootnode_addrs"], [this.hub!.wsAddr]);
      cfg.setIn(["fiber", "announce_listening_addr"], "false"); // failsafe schema: scalars are strings
      this.phase = "node start";
      await fiber.start(cfg.toString({ lineWidth: 0 }), bytesOf(keys.fiber), bytesOf(keys.ckb), undefined, "info", "/quorum");
      this.fiber = fiber;
      addEventListener("pagehide", () => void fiber.stop().catch(() => {}));
      if (process.env.NODE_ENV !== "production") (globalThis as Record<string, unknown>).__quorum = { fiber, wallet: this, ccc: () => import("@ckb-ccc/core") };
      this.phase = "node info";
      this.pubkey = (await fiber.nodeInfo()).pubkey as string;
      this.address = await this.ckbAddress(keys.ckb);
      this.phase = "connect hub";
      await this.connectHub();
      this.phase = "channel";
      await this.ensureChannel();
    } catch (e) {
      console.error(`[quorum] wallet failed during ${this.phase}`, e);
      this.set({ step: "error", message: `${(e as Error).message} (during ${this.phase})` });
    }
  }

  private keys(): { fiber: string; ckb: string } {
    const saved = localStorage.getItem(KEY_STORE);
    if (saved) return JSON.parse(saved);
    const rand = () => hexOf(crypto.getRandomValues(new Uint8Array(32)));
    const keys = { fiber: rand(), ckb: rand() };
    localStorage.setItem(KEY_STORE, JSON.stringify(keys));
    return keys;
  }

  private async ckbAddress(ckbKey: string) {
    const { ccc } = await import("@ckb-ccc/core");
    const signer = new ccc.SignerCkbPrivateKey(new ccc.ClientPublicTestnet(), "0x" + ckbKey);
    return signer.getRecommendedAddress();
  }

  private async l1Balance(): Promise<number> {
    const { ccc } = await import("@ckb-ccc/core");
    const client = new ccc.ClientPublicTestnet();
    const { script } = await ccc.Address.fromString(this.address, client);
    return Number(await client.getBalance([script])) / 1e8;
  }

  private async hubConnected(): Promise<boolean> {
    const { peers } = (await this.fiber!.listPeers()) as { peers: { pubkey: string }[] };
    return peers.some((p) => p.pubkey === this.hub!.pubkey);
  }

  private async connectHub() {
    // The hub is our bootnode, so a fresh node dials it by itself on start. Interfering with
    // that first handshake (dropping the session at the hub and dialling again) panics the
    // WASM node, so give the node's own dial time to land first.
    for (let i = 0; i < 8; i++) {
      if (await this.hubConnected()) return;
      await sleep(1500);
    }
    // After a reload the hub can still hold this key's previous session and ignore a new dial,
    // so each attempt first asks the hub to drop any session for us, then dials.
    const deadline = Date.now() + 120_000;
    while (Date.now() < deadline) {
      await fetch("/api/hub/reset-peer", {
        method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ pubkey: this.pubkey }),
      }).catch(() => {});
      await sleep(1500);
      // Don't await the dial: one issued while the node is busy can stay pending.
      void this.fiber!.connectPeer({ address: this.hub!.wsAddr } as never)
        .catch((e) => console.warn("[quorum] connect_peer", e));
      for (let i = 0; i < 5; i++) {
        await sleep(2000);
        if (await this.hubConnected()) return;
      }
    }
    throw new Error("could not connect to the Quorum hub");
  }

  private async hubChannels(): Promise<RawChannel[]> {
    const { channels } = (await this.fiber!.listChannels({ pubkey: this.hub!.pubkey } as never)) as { channels: RawChannel[] };
    return channels;
  }

  private async ensureChannel() {
    let chans = await this.hubChannels();
    if (chans.some((c) => c.state.state_name === "ChannelReady")) return this.becomeReady();

    if (!chans.length) {
      // Funding: channel capacity plus room for the funding transaction fee.
      const need = this.hub!.channelCkb + 2;
      let bal = await this.l1Balance();
      let opened = false;
      if (bal < need) {
        this.set({ step: "needs_funds", address: this.address, balanceCkb: bal, needCkb: need });
        while (bal < need && !opened) {
          const signer = this.externalSigner;
          if (signer) {
            this.externalSigner = null;
            try {
              await this.openFromWallet(signer);
              opened = true;
              break;
            } catch (e) {
              console.error("[quorum] wallet funding failed", e);
              this.set({ step: "needs_funds", address: this.address, balanceCkb: bal, needCkb: need, error: (e as Error).message });
            }
          }
          await sleep(2000);
          bal = await this.l1Balance();
          if (this.state.step === "needs_funds") this.set({ ...this.state, balanceCkb: bal });
        }
      }
      if (!opened) {
        this.set({ step: "opening_channel", detail: "Proposing a channel to the Quorum hub…" });
        await this.fiber!.openChannel({ pubkey: this.hub!.pubkey, funding_amount: hex(BigInt(this.hub!.channelCkb) * BigInt(100_000_000)), public: false });
      }
    }
    for (;;) {
      chans = await this.hubChannels();
      const c = chans[0];
      if (c?.state.state_name === "ChannelReady") return this.becomeReady();
      this.set({ step: "opening_channel", detail: c ? `Waiting for the funding transaction to confirm (${c.state.state_name})…` : "Waiting for the hub…" });
      await sleep(4000);
    }
  }

  /**
   * After a (re)start the node needs a while before its own channel is in its routing graph;
   * until then payments fail with "no path found". Probe with a dry run until it routes.
   */
  private async becomeReady() {
    this.set({ step: "opening_channel", detail: "Syncing your channel with the hub…" });
    await this.waitRoutable(180_000);
    this.set({ step: "ready" });
  }

  private async routable(): Promise<boolean> {
    try {
      await this.fiber!.sendPayment({ target_pubkey: this.hub!.pubkey, amount: hex(1), keysend: true, dry_run: true,
        final_tlc_expiry_delta: hex(this.hub!.tlcExpiryMs), tlc_expiry_limit: hex(this.hub!.tlcExpiryMs + 24 * 3600_000) } as never);
      return true;
    } catch {
      return false;
    }
  }

  private async waitRoutable(timeoutMs: number) {
    const deadline = Date.now() + timeoutMs;
    while (!(await this.routable())) {
      if (Date.now() > deadline) throw new Error("your channel to the hub isn't routable yet; try again shortly");
      await sleep(3000);
    }
  }

  /** Fund the channel from a connected CKB wallet instead of this node's own address. */
  fundWith(signer: Signer) {
    this.externalSigner = signer;
  }

  /**
   * External funding: the node builds the funding transaction from the wallet's cells, the
   * wallet signs it, and the node broadcasts it. Closing the channel pays back to the wallet.
   */
  private async openFromWallet(signer: Signer) {
    const { ccc } = await import("@ckb-ccc/core");
    const { cccA } = await import("@ckb-ccc/core/advanced");
    this.set({ step: "opening_channel", detail: "Reading your wallet…" });
    const lock = (await signer.getRecommendedAddressObj()).script;
    // The lock's own cell deps (Omnilock, JoyID, …): let the wallet prepare a throwaway tx.
    const probe = ccc.Transaction.from({});
    await probe.completeInputsAtLeastOne(signer);
    const prepared = await signer.prepareTransaction(probe);
    const deps = prepared.cellDeps.map((d) => ({
      dep_type: d.depType === "depGroup" ? "dep_group" : "code",
      out_point: { tx_hash: d.outPoint.txHash, index: hex(d.outPoint.index) },
    }));
    const script = { code_hash: lock.codeHash, hash_type: lock.hashType, args: lock.args };
    this.set({ step: "opening_channel", detail: "Proposing a channel to the Quorum hub…" });
    const { channel_id, unsigned_funding_tx } = await this.fiber!.openChannelWithExternalFunding({
      pubkey: this.hub!.pubkey,
      funding_amount: hex(BigInt(this.hub!.channelCkb) * BigInt(100_000_000)),
      public: false,
      funding_lock_script: script,
      shutdown_script: script,
      funding_lock_script_cell_deps: deps,
      // Non-secp256k1 witnesses (Omnilock, JoyID) are larger than the node's fee estimate assumes.
      funding_fee_rate: hex(3000),
    } as never);
    try {
      const unsigned = cccA.JsonRpcTransformers.transactionTo(unsigned_funding_tx as never);
      this.set({ step: "opening_channel", detail: "Approve the funding transaction in your wallet…" });
      const signed = await signer.signTransaction(unsigned.clone());
      // The node only accepts the transaction it built; a wallet may only add signatures.
      if (signed.hash() !== unsigned.hash()) throw new Error("your wallet changed the funding transaction; try another wallet");
      await this.fiber!.submitSignedFundingTx({ channel_id, signed_funding_tx: cccA.JsonRpcTransformers.transactionFrom(signed) as never });
    } catch (e) {
      await this.fiber!.abandonChannel({ channel_id } as never).catch(() => {});
      throw e;
    }
  }

  /** Ask the server's testnet sponsor to send this wallet CKB on L1. */
  async requestSponsor() {
    const res = await fetch("/api/testnet/sponsor", {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ address: this.address }),
    });
    const j = await res.json();
    if (!res.ok) throw new Error(j.error ?? "sponsor failed");
    this.set({ step: "funding", address: this.address, txHash: j.txHash });
    return j.txHash as string;
  }

  async info(): Promise<WalletInfo> {
    if (!this.fiber || !this.hub) throw new Error("wallet starting");
    const ch = (await this.hubChannels()).find((c) => c.state.state_name === "ChannelReady");
    return {
      pubkey: this.pubkey,
      availableCkb: ch ? toCkb(ch.local_balance) - toCkb(ch.offered_tlc_balance) : 0,
      heldCkb: ch ? toCkb(ch.offered_tlc_balance) : 0,
      channelReady: !!ch,
    };
  }

  async payHold(invoice: string, tlcExpiryMs: number): Promise<void> {
    if (!this.fiber) throw new Error("wallet not started");
    try {
      await this.sendHold(invoice, tlcExpiryMs);
    } catch (e) {
      // Shortly after a restart the node's own channel may not be routable yet.
      const msg = (e as Error).message ?? "";
      if (!/outbound liquidity|no path found/i.test(msg)) throw e;
      console.warn("[quorum] route not ready, waiting and retrying");
      await this.waitRoutable(60_000);
      await this.sendHold(invoice, tlcExpiryMs);
    }
  }

  private async sendHold(invoice: string, tlcExpiryMs: number) {
    const res = (await this.fiber!.sendPayment({
      invoice,
      timeout: hex(120),
      final_tlc_expiry_delta: hex(tlcExpiryMs),
      // The limit must leave room above the final delta for Fiber's random expiry reserve.
      tlc_expiry_limit: hex(tlcExpiryMs + 24 * 3600_000),
    })) as { status: string; failed_error?: string };
    if (res.status === "Failed") throw new Error(res.failed_error ?? "payment failed");
  }
}
