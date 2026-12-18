// Runtime configuration. Every value can be overridden by an environment variable.

const num = (name: string, dflt: number): number => {
  const v = process.env[name];
  return v === undefined ? dflt : Number(v);
};
const HOUR = 3600_000;

export const config = {
  port: num("PORT", 8787),
  dbPath: process.env.DB_PATH ?? "quorum.db",
  hubRpc: process.env.HUB_RPC ?? "http://127.0.0.1:8227",
  /** Dev-only: a native voter node the web app can pay through. Mocked wallet. */
  devVoterRpc: process.env.DEV_VOTER_RPC ?? "http://127.0.0.1:8237",
  currency: process.env.FIBER_CURRENCY ?? "Fibt",

  hold: {
    /**
     * TLC expiry the voter client is asked to set when paying (ms). Only the voter's own node can
     * pay a renewal, so this is how long support survives while the backer is away. Fiber caps a
     * payment's expiry at 14 days and the payer allows 24 h on top for its random reserve, so
     * 11 days is the longest comfortable hold. Verified on testnet: a real TLC of 11.3 days.
     */
    tlcExpiryMs: num("HOLD_TLC_EXPIRY_MS", 11 * 24 * HOUR),
    /**
     * Offer a renewal hold this long after a hold was received. Renewing needs the backer's tab
     * open, so renew early and often: each visit pushes the deadline out to a full hold again.
     */
    renewAfterMs: num("HOLD_RENEW_AFTER_MS", 24 * HOUR),
    /**
     * Cancel a hold, renewed or not, once its TLC is within this margin of expiry.
     * The voter's node force-closes before an offered TLC expires, so this must be generous.
     */
    cancelMarginMs: num("HOLD_CANCEL_MARGIN_MS", 36 * HOUR),
    /** Invoice expiry for an unpaid hold (seconds). Does not affect held TLCs. */
    invoiceExpirySec: num("HOLD_INVOICE_EXPIRY_SEC", 6 * 3600),
  },

  conviction: {
    /** Half-life of conviction, in days of conviction-clock time. */
    halfLifeDays: num("CONVICTION_HALF_LIFE_DAYS", 3),
    /**
     * Demo clock: conviction time runs this many times faster than wall time.
     * 1 = real time. Anything else is a demo acceleration and must be disclosed.
     */
    timeScale: num("CONVICTION_TIME_SCALE", 1),
    /** Size of the fund proposals draw from (CKB). */
    fundCkb: num("CONVICTION_FUND_CKB", 1_000_000),
    /** Max share of the fund one proposal may ask for (1Hive's beta). */
    maxRatio: num("CONVICTION_MAX_RATIO", 0.2),
    /** Weight (1Hive's rho), scaled against the reference electorate. */
    weight: num("CONVICTION_WEIGHT", 0.0025),
    /** Reference electorate: CKB expected to participate. */
    electorateCkb: num("CONVICTION_ELECTORATE_CKB", 1_000),
  },

  pollMs: num("POLL_MS", 2000),

  /** Hub's WebSocket multiaddr, for browser Fiber nodes to dial. Set it directly, or set
   *  HUB_PUBLIC_HOST and the server builds a wss address (port 443, TLS at the proxy). */
  hubWsAddr: process.env.HUB_WS_ADDR ?? "/ip4/127.0.0.1/tcp/8228/ws/p2p/QmaV4nQo4nk7bFxNZ8vWRqm7PXF9LNf8ESCuw6oNuxggAL",
  hubPublicHost: process.env.HUB_PUBLIC_HOST ?? "",

  /** Warn (in /api/health and the log) when on-chain funds fall below these. */
  funds: {
    hubLowCkb: num("HUB_LOW_CKB", 1_000),
    sponsorLowCkb: num("SPONSOR_LOW_CKB", 2_000),
  },

  /** Testnet sponsor: on-chain CKB for a new browser wallet's first channel. */
  sponsor: {
    grantCkb: num("SPONSOR_GRANT_CKB", 400),
    dailyLimit: num("SPONSOR_DAILY_LIMIT", 50),
    /** Channel size the browser wallet opens with the grant. */
    channelCkb: num("SPONSOR_CHANNEL_CKB", 300),
  },
};
