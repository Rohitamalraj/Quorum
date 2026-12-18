"use client";
// Landing page: blur-in hero, a sticky scroll scene, a feature accordion, a marquee,
// alternating product rows, safety tiles and a closing call to action.
import Link from "next/link";
import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { api } from "@/lib/api";
import { usePoll } from "@/lib/hooks";
import { BlurText, Marquee, Reveal } from "@/components/Motion";
import { Showcase } from "@/components/Showcase";
import { Icon, type IconName } from "@/components/Icons";

const PILLARS: { icon: IconName; title: string; body: string }[] = [
  { icon: "hold", title: "Back a proposal", body: "Put a refundable hold behind it from a Fiber node in your browser." },
  { icon: "clock", title: "Build conviction", body: "Support grows the longer you hold. Patience counts, not just size." },
  { icon: "undo", title: "Withdraw anytime", body: "Cancel and the hold comes straight back. Free and instant." },
  { icon: "chain", title: "Recorded on CKB", body: "Passed proposals are written to L1 so anyone can verify them." },
];

const FEATURES = [
  { title: "Hold, don't lock", body: "Your CKB stays in your own Fiber channel: not spent, not sent, not frozen for 30 days.", stat: "0 days", caption: "of lock-up. Nervos DAO voting needs 180 epochs, about 30 days." },
  { title: "Conviction over time", body: "Support builds smoothly while you hold and fades when it leaves, with a 3-day half-life.", stat: "3 days", caption: "half-life. A patient small backer can outweigh a big new one." },
  { title: "Instant refunds", body: "Quorum's holds have no preimage, so they can only ever be refunded, never collected.", stat: "33 ms", caption: "refund, measured in the browser on CKB testnet." },
  { title: "Support that outlasts your visit", body: "Each hold lasts 11 days and renews whenever you open Quorum, so your support stays live for days after you close the tab.", stat: "9 days", caption: "of live support after your last visit. A guard refunds a hold 36 h before it could expire." },
  { title: "Thresholds that scale", body: "Bigger asks need more conviction, so small proposals aren't gated like large ones.", stat: "ρ·E/(β−a)²", caption: "the conviction-voting threshold used by 1Hive and Commons Stack." },
  { title: "On-chain records", body: "Passing writes a 74-byte record cell to CKB L1 with the proposal's hash and final score.", stat: "74 B", caption: "on L1, verified against the proposal text by hash." },
];

const STACK = ["Fiber Network", "CKB L1", "Hold invoices", "fiber-js WASM", "CCC SDK", "Nervos DAO", "Conviction voting", "Testnet"];

const SAFETY: { icon: IconName; label: string }[] = [
  { icon: "key", label: "No preimage" },
  { icon: "shield", label: "Expiry guard" },
  { icon: "eye", label: "Never settles" },
  { icon: "undo", label: "Always refunds" },
  { icon: "code", label: "Open source" },
];

export default function Landing() {
  const { data } = usePoll(api.proposals, 5000);
  const [open, setOpen] = useState(0);

  return (
    <div className="landing">
      <section className="hero">
        <Reveal y={6}><p className="eyebrow"><i className="pip" style={{ background: "#fff" }} />Governance you can take back</p></Reveal>
        <BlurText as="h1" className="display" text="Back what you believe in. | Keep your CKB." delay={0.1} />
        <Reveal delay={0.5}>
          <p className="lead">
            Support CKB proposals with a refundable Fiber hold instead of a 30-day Nervos DAO lock.
            Conviction builds while you hold, and you can take it back at any moment.
          </p>
          <p className="note"><i className="pip" style={{ background: "#f2f08a" }} />Funds never move · Refund in milliseconds</p>
          <div className="ctas">
            <Link className="pill" href="/proposals">Back a proposal</Link>
            <Link className="pill ghost" href="/how">How it works</Link>
          </div>
        </Reveal>
      </section>

      <Showcase proposals={data ?? []} />

      <section className="pillars">
        {PILLARS.map((x, i) => (
          <Reveal key={x.title} delay={i * 0.08}>
            <h3><Icon name={x.icon} /> {x.title}</h3>
            <p>{x.body}</p>
          </Reveal>
        ))}
      </section>

      <section className="block" id="features">
        <Reveal><p className="eyebrow"><i className="pip" style={{ background: "#e6c34a" }} />Features</p></Reveal>
        <BlurText as="h2" className="display sm" text="Everything you need to vote, nothing that locks you in" inView />
        <Reveal><p className="lead">Quorum is deliberately small.<br />Every piece exists to make support cheap to give and free to take back.</p></Reveal>
        <Reveal className="accordion">
          <div className="acc-list">
            {FEATURES.map((x, i) => (
              <button key={x.title} className={`acc-item${i === open ? " on" : ""}`} onClick={() => setOpen(i)}>
                <span className="acc-title">{x.title}</span>
                <AnimatePresence initial={false}>
                  {i === open && (
                    <motion.span
                      className="acc-body"
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: "auto", opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
                    >
                      {x.body}
                    </motion.span>
                  )}
                </AnimatePresence>
              </button>
            ))}
          </div>
          <div className="grain mono-grain acc-visual">
            <AnimatePresence mode="wait">
              <motion.div
                key={open}
                className="acc-stat"
                initial={{ opacity: 0, filter: "blur(10px)", y: 10 }}
                animate={{ opacity: 1, filter: "blur(0px)", y: 0 }}
                exit={{ opacity: 0, filter: "blur(10px)", y: -10 }}
                transition={{ duration: 0.4 }}
              >
                <strong>{FEATURES[open].stat}</strong>
                <span>{FEATURES[open].caption}</span>
              </motion.div>
            </AnimatePresence>
          </div>
        </Reveal>
      </section>

      <section className="block" id="stack">
        <Reveal><p className="eyebrow"><i className="pip" style={{ background: "#7fe0e6" }} />Built on</p></Reveal>
        <BlurText as="h2" className="display sm" text="Runs on the Nervos stack" inView />
        <Reveal>
          <p className="lead">Payment channels hold the backing. The CKB chain keeps the record.</p>
          <Link className="pill" href="/proposals">Back a proposal on testnet</Link>
        </Reveal>
        <Reveal>
          <Marquee seconds={28}>
            {STACK.map((t) => <div key={t} className="tile">{t}</div>)}
          </Marquee>
        </Reveal>
      </section>

      <section className="block" id="how">
        <Reveal><p className="eyebrow"><i className="pip" style={{ background: "#4f7cf0" }} />How it works</p></Reveal>
        <BlurText as="h2" className="display sm" text="Back it. Hold it. Take it back." inView />
        <Reveal>
          <p className="lead">A full Fiber node runs in your browser. Back a proposal in one click and keep your CKB in your own channel.</p>
          <Link className="pill ghost" href="/how">Read how it works</Link>
        </Reveal>

        <Row title="Back in one click" body="Pick an amount and back it. Your browser pays a hold invoice over Fiber: the CKB is locked in your channel, but nobody can collect it." chip="Fiber hold invoice · 11-day TLC">
          <div className="win">
            <span className="win-head"><i className="pip" style={{ background: "#6fd3a6" }} />Back this proposal</span>
            <span className="win-amount">10.00 <small>CKB</small></span>
            <span className="win-btn">Back it</span>
          </div>
        </Row>
        <Row flip title="Take it back instantly" body="Withdrawing cancels the hold invoice. Fiber returns the payment to your channel straight away, for free. Leaving costs nothing, so support on Quorum is always real." chip="cancel_invoice · ~33 ms">
          <div className="win">
            <span className="r-row"><b>Hold</b><span>10.00 CKB</span></span>
            <span className="r-row"><b>Status</b><span>cancelled</span></span>
            <span className="r-row"><b>Refund</b><span className="okc">+10.00 CKB</span></span>
            <span className="r-row"><b>Fee</b><span>0</span></span>
          </div>
        </Row>
        <Row title="Passed proposals live on CKB" body="When conviction crosses the threshold, Quorum writes a record cell to L1. Anyone can read it back and check it against the proposal's exact text." chip="74-byte record cell · verifiable">
          <div className="win">
            <span className="win-head"><i className="pip" style={{ background: "#e6c34a" }} />Passed · on-chain</span>
            <span className="r-row"><b>Conviction</b><span>280.65</span></span>
            <span className="r-row"><b>Threshold</b><span>273.23</span></span>
            <span className="r-row"><b>Hash</b><span className="okc">✓ matches</span></span>
          </div>
        </Row>
      </section>

      <section className="block" id="safety">
        <Reveal><p className="eyebrow"><i className="pip" style={{ background: "#6fd3a6" }} />Safety</p></Reveal>
        <BlurText as="h2" className="display sm" text="Built so it can't take your money" inView />
        <Reveal><p className="lead">Holds have no preimage and Quorum never settles. Every path ends with your CKB back in your channel.</p></Reveal>
        <div className="safety">
          {SAFETY.map((s, i) => (
            <Reveal key={s.label} delay={i * 0.06} className="safe-tile">
              <Icon name={s.icon} size={38} />
              <span>{s.label}</span>
            </Reveal>
          ))}
        </div>
        <Reveal><p className="fine">Runs on CKB testnet today. Not audited. Holds last 11 days, renew on every visit, and are refunded 36 h before they could expire, so your channel is never force-closed.</p></Reveal>
      </section>

      <section className="block">
        <Reveal className="getstarted">
          <div className="gs-card">
            <p className="eyebrow"><i className="pip" style={{ background: "#fff" }} />Get started</p>
            <h2 className="display sm">Your voice, finally without the lock. And finally easy to take back.</h2>
            <p className="lead">Thirty-day locks keep most holders out of governance. Quorum lets anyone back what they believe in, and change their mind for free.</p>
            <Link className="pill" href="/proposals">Back a proposal</Link>
          </div>
          <div className="grain mono-grain gs-visual">
            <div className="win wide">
              <span className="win-head">Conviction · Fiber Python SDK</span>
              <svg viewBox="0 0 300 90" className="spark" aria-hidden>
                <path d="M0 88 C60 86 90 70 130 52 S210 18 300 10" fill="none" stroke="#f2f2f0" strokeWidth="1.6" />
                <line x1="0" x2="300" y1="16" y2="16" stroke="#777" strokeDasharray="2 3" />
              </svg>
            </div>
          </div>
        </Reveal>
      </section>
    </div>
  );
}

function Row({ title, body, chip, children, flip }: {
  title: string; body: string; chip: string; children: React.ReactNode; flip?: boolean;
}) {
  return (
    <div className={`row${flip ? " flip" : ""}`}>
      <Reveal className="grain mono-grain row-visual">{children}</Reveal>
      <Reveal delay={0.1} className="row-text">
        <h3 className="display xs">{title}</h3>
        <p className="lead">{body}</p>
        <p className="note"><i className="pip" style={{ background: "#f2f08a" }} />{chip}</p>
      </Reveal>
    </div>
  );
}
