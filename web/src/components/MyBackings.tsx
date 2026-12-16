"use client";
import { api, type VoterBacking } from "@/lib/api";
import { usePoll } from "@/lib/hooks";
import { ckb } from "@/lib/format";
import type { WalletInfo } from "@/lib/wallet";

const LABEL: Record<VoterBacking["state"], string> = {
  awaiting_payment: "Opening",
  held: "Backing",
  withdrawn: "Withdrawn · refunded",
  lapsed: "Lapsed · refunded",
  failed: "Not paid",
};

export function MyBackings({ walletInfo, onChange }: { walletInfo: WalletInfo | null; onChange: () => void }) {
  const pubkey = walletInfo?.pubkey ?? "";
  const { data, refresh } = usePoll(() => (pubkey ? api.voterBackings(pubkey) : Promise.resolve([])), 3000, [pubkey]);

  async function withdraw(id: number) {
    await api.withdraw(id);
    refresh();
    onChange();
  }

  const live = data?.filter((b) => b.state === "held") ?? [];
  const past = data?.filter((b) => b.state !== "held") ?? [];
  return (
    <section>
      <h1>My backings</h1>
      {walletInfo && (
        <p className="muted">
          {ckb(walletInfo.heldCkb)} CKB held across {live.length} proposal{live.length === 1 ? "" : "s"} ·{" "}
          {ckb(walletInfo.availableCkb)} CKB free in your channel
        </p>
      )}
      <div className="panel">
        {live.length === 0 && <p className="muted">You're not backing anything right now.</p>}
        <table className="supporters">
          <tbody>
            {live.map((b) => (
              <tr key={b.id}>
                <td><a href={`/p/${b.proposal_id}`}>{b.proposal}</a></td>
                <td>{ckb(b.amount_ckb)} CKB</td>
                <td>{LABEL[b.state]}</td>
                <td><button className="secondary small" onClick={() => withdraw(b.id)}>Withdraw</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {past.length > 0 && (
        <>
          <h3>History</h3>
          <table className="supporters muted">
            <tbody>
              {past.map((b) => (
                <tr key={b.id}>
                  <td>{b.proposal}</td>
                  <td>{ckb(b.amount_ckb)} CKB</td>
                  <td>{LABEL[b.state]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </section>
  );
}
