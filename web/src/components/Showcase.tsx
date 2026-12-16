"use client";
// Sticky, scroll-driven hero scene. Scattered, blurred "DAO lock" notes drift away while live
// proposals fall into place: the story of moving from a 30-day lock to a refundable hold.
import { motion, useScroll, useTransform, useMotionValueEvent, type MotionValue } from "motion/react";
import { useRef, useState } from "react";
import Link from "next/link";
import type { ProposalView } from "@/lib/api";
import { ckb } from "@/lib/format";
import { ConvictionBar } from "@/components/ConvictionBar";

interface Pose { x: number; y: number; r: number; s: number; b: number; o: number }
const lerp = (a: Pose, z: Pose) => (k: keyof Pose) => [a[k], z[k]];
/** Linear ramp from 0 to 1 across [a, b], clamped. A plain function keeps Motion from handing
 *  opacity to the browser's native scroll timeline, which tracks the wrong range here. */
const ramp = (a: number, b: number) => (v: number) => Math.min(1, Math.max(0, (v - a) / (b - a)));

/** Things that disappear: the old way of voting. */
const CLUTTER: { kind: "note" | "lock" | "sheet"; text: string; from: Pose; to: Pose }[] = [
  { kind: "lock", text: "Nervos DAO lock · 180 epochs", from: { x: -330, y: -120, r: -8, s: 1, b: 0, o: 1 }, to: { x: -520, y: -260, r: -18, s: 0.8, b: 8, o: 0 } },
  { kind: "note", text: "Unlock window: 14 Jan", from: { x: -300, y: 110, r: 6, s: 0.9, b: 1, o: 1 }, to: { x: -480, y: 260, r: 14, s: 0.8, b: 8, o: 0 } },
  { kind: "sheet", text: "Quorum 40% · 5.97M / 15M", from: { x: -10, y: -170, r: 2, s: 0.95, b: 0, o: 1 }, to: { x: 0, y: -330, r: 10, s: 0.8, b: 8, o: 0 } },
  { kind: "note", text: "Metaforo binding required", from: { x: 280, y: 130, r: -5, s: 0.9, b: 2, o: 1 }, to: { x: 480, y: 280, r: -14, s: 0.8, b: 8, o: 0 } },
  { kind: "lock", text: "Whitelist only", from: { x: 330, y: -130, r: 7, s: 0.85, b: 3, o: 0.9 }, to: { x: 520, y: -260, r: 16, s: 0.8, b: 8, o: 0 } },
  { kind: "sheet", text: "Vote failed: not enough turnout", from: { x: 60, y: 170, r: -3, s: 0.85, b: 4, o: 0.8 }, to: { x: 80, y: 330, r: -10, s: 0.8, b: 8, o: 0 } },
];

const CAPTIONS = [
  "Voting today locks your CKB for 30 days.",
  "So proposals stall at 40% of quorum.",
  "Quorum: back it with a hold. Take it back anytime.",
];

export function Showcase({ proposals }: { proposals: ProposalView[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress: p } = useScroll({ target: ref, offset: ["start start", "end end"] });
  const [caption, setCaption] = useState(0);
  useMotionValueEvent(p, "change", (v) => setCaption(v < 0.3 ? 0 : v < 0.6 ? 1 : 2));
  const frameScale = useTransform(p, [0, 1], [0.94, 1]);
  const glowBottom = useTransform(p, ramp(0.4, 1));

  return (
    <section ref={ref} className="scene">
      <div className="scene-sticky">
        <motion.div className="grain mono-grain scene-frame" style={{ scale: frameScale }}>
          <motion.div className="grain-bottom" style={{ opacity: glowBottom }} aria-hidden />
          <div className="scene-stage">
            {CLUTTER.map((c, i) => <Clutter key={i} item={c} p={p} />)}
            {proposals.slice(0, 3).map((pr, i) => <Live key={pr.id} pr={pr} i={i} p={p} />)}
            <motion.p
              key={caption}
              className="scene-caption"
              initial={{ opacity: 0, filter: "blur(6px)", y: 6 }}
              animate={{ opacity: 1, filter: "blur(0px)", y: 0 }}
              transition={{ duration: 0.5 }}
            >
              {CAPTIONS[caption]}
            </motion.p>
          </div>
        </motion.div>
      </div>
    </section>
  );
}

function Clutter({ item, p }: { item: (typeof CLUTTER)[number]; p: MotionValue<number> }) {
  const at = lerp(item.from, item.to);
  const range = [0.15, 0.6];
  const x = useTransform(p, range, at("x"));
  const y = useTransform(p, range, at("y"));
  const rotate = useTransform(p, range, at("r"));
  const scale = useTransform(p, range, at("s"));
  const opacity = useTransform(p, (v) => { const [a, z] = at("o"); return a + (z - a) * ramp(range[0], range[1])(v); });
  const filter = useTransform(p, range, at("b"), { clamp: true });
  const blur = useTransform(filter, (b) => `blur(${b}px)`);
  return (
    <motion.div className={`clutter ${item.kind}`} style={{ x, y, rotate, scale, opacity, filter: blur }}>
      {item.kind === "sheet" && <span className="sheet-lines" aria-hidden />}
      {item.text}
    </motion.div>
  );
}

function Live({ pr, i, p }: { pr: ProposalView; i: number; p: MotionValue<number> }) {
  const start = [{ x: -260, y: 260 }, { x: 40, y: 300 }, { x: 300, y: 260 }][i];
  const end = { x: 0, y: -150 + i * 122 };
  const range = [0.45, 0.85];
  const x = useTransform(p, range, [start.x, end.x]);
  const y = useTransform(p, range, [start.y, end.y]);
  const rotate = useTransform(p, range, [(i - 1) * 9, 0]);
  const opacity = useTransform(p, ramp(0.4, 0.6));
  const b = useTransform(p, range, [10, 0]);
  const filter = useTransform(b, (v) => `blur(${v}px)`);
  return (
    <motion.div className="live-card" style={{ x, y, rotate, opacity, filter }}>
      <Link href={`/p/${pr.id}`}>
        <span className="float-title">{pr.title}</span>
        <ConvictionBar p={pr} />
        <span className="float-meta">{ckb(pr.stakeCkb)} CKB held · {pr.supporters} backing · refundable</span>
      </Link>
    </motion.div>
  );
}
