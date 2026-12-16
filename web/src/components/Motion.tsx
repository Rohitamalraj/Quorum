"use client";
// Motion building blocks for the landing page: blur-in text, scroll reveals and a marquee.
import { motion, useReducedMotion, type Variants } from "motion/react";
import type { ReactNode } from "react";

const EASE = [0.22, 1, 0.36, 1] as const;

/** Words arrive one after another out of a blur. "|" forces a line break. */
export function BlurText({ text, as = "h1", className, delay = 0, inView = false }: {
  text: string; as?: "h1" | "h2" | "p"; className?: string; delay?: number; inView?: boolean;
}) {
  const reduce = useReducedMotion();
  const Tag = motion[as];
  const lines = text.split("|").map((l) => l.trim().split(" "));
  const parent: Variants = { hidden: {}, show: { transition: { staggerChildren: 0.06, delayChildren: delay } } };
  const child: Variants = {
    hidden: reduce ? { opacity: 0 } : { opacity: 0, filter: "blur(12px)", y: 10 },
    show: { opacity: 1, filter: "blur(0px)", y: 0, transition: { duration: 0.8, ease: EASE } },
  };
  const trigger = inView
    ? { whileInView: "show", viewport: { once: true, margin: "-15% 0px" } }
    : { animate: "show" };
  return (
    <Tag className={className} variants={parent} initial="hidden" {...trigger}>
      {lines.map((words, l) => (
        <span key={l} style={{ display: "block" }}>
          {words.map((w, i) => (
            <motion.span key={i} variants={child} style={{ display: "inline-block", whiteSpace: "pre" }}>
              {w}{i < words.length - 1 ? " " : ""}
            </motion.span>
          ))}
        </span>
      ))}
    </Tag>
  );
}

/** Fades and un-blurs its children when they scroll into view. */
export function Reveal({ children, delay = 0, className, y = 18 }: {
  children: ReactNode; delay?: number; className?: string; y?: number;
}) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      className={className}
      initial={reduce ? { opacity: 0 } : { opacity: 0, filter: "blur(10px)", y }}
      whileInView={{ opacity: 1, filter: "blur(0px)", y: 0 }}
      viewport={{ once: true, margin: "-12% 0px" }}
      transition={{ duration: 0.9, ease: EASE, delay }}
    >
      {children}
    </motion.div>
  );
}

/** An endless horizontal loop, faded at both edges. */
export function Marquee({ children, seconds = 30 }: { children: ReactNode; seconds?: number }) {
  return (
    <div className="marquee">
      <div className="marquee-track" style={{ animationDuration: `${seconds}s` }}>
        {children}
        <span aria-hidden style={{ display: "contents" }}>{children}</span>
      </div>
    </div>
  );
}
