"use client";
import { useMemo, useState } from "react";
import { LineChart } from "@/components/LineChart";
import { daysToReach, heldFor } from "@/lib/conviction";
import { ckb } from "@/lib/format";

const H = 3600_000;
const DAY = 24 * H;

export default function HowPage() {
  return (
    <section className="how">
      <h1>How Quorum decides</h1>
      <p className="lede">
        Support is measured in <strong>conviction</strong>: how much CKB you hold behind a proposal, and for how long.
        It grows while you keep backing and fades after you withdraw. A proposal passes when its conviction crosses a
        threshold that scales with what it asks for. There is no deadline.
      </p>
      <Patience />
      <FiberDesktop />
      <Mechanics />
    </section>
  );
}

/** Brief §10: the small-but-patient supporter outweighs the large-but-new one. */
function Patience() {
  const halfLifeDays = 3;
  const k = Math.LN2 / halfLifeDays;
  const now = 72 * H;
  const people = [
    { id: "a", label: "A · 10 CKB", amount: 10, start: 0, color: "var(--series-1)" },
    { id: "b", label: "B · 100 CKB", amount: 100, start: 70 * H, color: "var(--series-2)" },
    { id: "c", label: "C · 10 CKB", amount: 10, start: 70 * H, color: "var(--series-3)" },
  ];
  // End at the comparison moment: what matters is who leads at 72 h.
  const xs = Array.from({ length: 145 }, (_, i) => i * H * 0.5);
  const series = people.map((p) => ({
    id: p.id, label: p.label, color: p.color,
    points: xs.map((x) => ({ x, y: x < p.start ? 0 : heldFor(p.amount, (x - p.start) / DAY, k) })),
  }));
  const at = (p: (typeof people)[number]) => heldFor(p.amount, (now - p.start) / DAY, k);
  const [a, b] = [at(people[0]), at(people[1])];

  return (
    <div className="panel story">
      <h2>Patience beats size</h2>
      <p>
        A has backed with 10 CKB for three days. B arrives with ten times as much, two hours ago.
        At the 72-hour mark, <strong>A has {(a / b).toFixed(1)}× B&apos;s conviction</strong>. Money still counts, but
        it has to stay committed. A late whale can&apos;t swing a decision the way it can in a snapshot vote.
      </p>
      <LineChart
        ariaLabel="Conviction over 96 hours for three supporters"
        series={series}
        formatX={(x) => `${Math.round(x / H)}h`}
        formatY={(y) => y.toFixed(y < 10 ? 1 : 0)}
      />
      <table className="data-table compact">
        <thead><tr><th>Supporter</th><th>Holds</th><th>For</th><th>Conviction at 72 h</th></tr></thead>
        <tbody>
          {people.map((p) => (
            <tr key={p.id}>
              <td><span className="sw" style={{ background: p.color }} />{p.label.split(" · ")[0]}</td>
              <td>{p.amount} CKB</td>
              <td>{Math.round((now - p.start) / H)} h</td>
              <td><strong>{at(p).toFixed(2)}</strong> CKB-days</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="muted small">Half-life {halfLifeDays} days, as in the testnet app. Conviction is in CKB-days.</p>
    </div>
  );
}

/**
 * Counterfactual for the real Fiber Desktop v1 vote. Turnout and quorum are from the
 * Nervos Talk thread; the voting window and half-life are assumptions the reader controls.
 */
function FiberDesktop() {
  const QUORUM = 15_000_000;
  const TURNOUT = 5_970_865;
  const [windowDays, setWindowDays] = useState(7);
  const [halfLife, setHalfLife] = useState(14);

  const k = Math.LN2 / halfLife;
  // Equivalent bar: the conviction the full quorum would build if held for the voting window.
  const threshold = heldFor(QUORUM, windowDays, k);
  const passDay = daysToReach(TURNOUT, threshold, k);
  const minHalfLife = (windowDays * Math.LN2) / -Math.log(1 - TURNOUT / QUORUM);
  const span = Math.max(windowDays * 2, Math.min(passDay ? passDay * 1.3 : windowDays * 6, 120));

  const series = useMemo(() => {
    const xs = Array.from({ length: 121 }, (_, i) => (i / 120) * span);
    return [{
      id: "s", label: "Same 5.97M CKB, held", color: "var(--series-1)",
      points: xs.map((d) => ({ x: d, y: heldFor(TURNOUT, d, k) })),
    }];
  }, [span, k]);

  return (
    <div className="panel story">
      <h2>Would Fiber Desktop v1 have passed?</h2>
      <p>
        The real vote drew <strong>{ckb(TURNOUT)} CKB</strong> of a <strong>{ckb(QUORUM)} CKB</strong> quorum, about
        40%. It wasn&apos;t rejected. It expired. Under Quorum the same support doesn&apos;t expire at a deadline;
        it keeps adding up. The bar below is set to be just as demanding: it&apos;s the conviction the full quorum
        would build if held for the whole voting window.
      </p>

      <div className="controls">
        <label>
          Voting window <strong>{windowDays} days</strong>
          <input type="range" min={3} max={21} value={windowDays} onChange={(e) => setWindowDays(+e.target.value)} />
        </label>
        <label>
          Conviction half-life <strong>{halfLife} days</strong>
          <input type="range" min={1} max={60} value={halfLife} onChange={(e) => setHalfLife(+e.target.value)} />
        </label>
      </div>

      <div className={`verdict ${passDay ? "yes" : "no"}`}>
        {passDay ? (
          <>✓ <strong>Passes on day {Math.ceil(passDay)}</strong> with the same supporters, instead of expiring on day {windowDays}.</>
        ) : (
          <>✗ <strong>Never passes</strong> at this half-life: support fades faster than 5.97M CKB can rebuild it.
            It passes once the half-life is at least {minHalfLife.toFixed(1)} days.</>
        )}
      </div>

      <LineChart
        ariaLabel="Conviction of 5.97 million CKB held steadily, against the quorum-equivalent threshold"
        series={series}
        threshold={{ y: threshold, label: "Quorum-equivalent" }}
        marker={{ x: windowDays, label: "deadline" }}
        formatX={(d) => `day ${Math.round(d)}`}
        formatY={(y) => `${(y / 1e6).toFixed(0)}M`}
      />
      <p className="muted small">
        Modelled, not observed. Turnout and quorum are from the{" "}
        <a href="https://talk.nervos.org/t/dis-fiber-desktop-v1-ground-up-rebuild-and-launch-fnn-desktop-app/10317" target="_blank" rel="noreferrer">Nervos Talk thread</a>.
        The window and half-life are assumptions: set them yourself. The real turnout counted Yes and No together;
        Quorum only counts backing, so this is the best case for the proposal. It assumes the same
        voters, not the extra ones a refundable hold might bring in. Rule of thumb: the same turnout passes whenever
        the half-life is at least {(minHalfLife / windowDays).toFixed(2)}× the voting window.
      </p>
    </div>
  );
}

function Mechanics() {
  return (
    <div className="panel story">
      <h2>What happens to your CKB</h2>
      <ol className="mech">
        <li><strong>Back:</strong> your node pays a Fiber <em>hold invoice</em>. The CKB is locked in your own channel, not sent.</li>
        <li><strong>Hold:</strong> Quorum creates the invoice from a random hash and never generates its preimage. Nobody, including Quorum, can claim the payment.</li>
        <li><strong>Renew:</strong> each hold lasts 11 days. Whenever you have Quorum open (at most once a day), your node quietly places a fresh hold and the old one is released, so your support stays live for about 9 days after your last visit, and no hold gets near its expiry.</li>
        <li><strong>Withdraw:</strong> the hold is cancelled and the CKB is spendable again in well under a second, with no fee.</li>
      </ol>
      <p className="muted small">
        The one real cost is opening a channel to Quorum, which locks about 100 CKB as a reserve for as long as the
        channel is open. That replaces Nervos DAO&apos;s 30-day lock per vote, and it is also what makes faking many voters cost something.
      </p>
    </div>
  );
}
