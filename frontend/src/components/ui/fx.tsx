/**
 * Small animated building blocks, written in the style of Aceternity UI
 * (Spotlight, Text Generate Effect, Moving Border, Card Spotlight) and React Bits
 * (Shiny Text, Split Text). Re-implemented here with `motion` + Tailwind so the app
 * has no copy-pasted third-party code to keep in sync.
 */
import { motion, useMotionTemplate, useMotionValue, useReducedMotion } from "motion/react";
import { useEffect, useState, type ReactNode, type MouseEvent } from "react";
import { cn } from "../../lib/cn";

/** Aceternity-style spotlight that follows the cursor across a section. */
export function SpotlightSection({ children, className }: { children: ReactNode; className?: string }) {
  const x = useMotionValue(-400);
  const y = useMotionValue(-400);
  const bg = useMotionTemplate`radial-gradient(520px circle at ${x}px ${y}px, rgba(242,193,78,0.10), transparent 70%)`;
  function onMove(e: MouseEvent<HTMLElement>) {
    const r = e.currentTarget.getBoundingClientRect();
    x.set(e.clientX - r.left);
    y.set(e.clientY - r.top);
  }
  return (
    <section onMouseMove={onMove} className={cn("relative overflow-hidden", className)}>
      <motion.div aria-hidden className="pointer-events-none absolute inset-0" style={{ background: bg }} />
      {children}
    </section>
  );
}

/** React Bits-style shiny text: a light band sweeps across the words. */
export function ShinyText({ children, className, base = "#145c3f" }: { children: ReactNode; className?: string; base?: string }) {
  return (
    <span
      className={cn("animate-shine bg-clip-text text-transparent", className)}
      style={{
        backgroundImage:
          `linear-gradient(110deg, ${base} 35%, #f2c14e 50%, ${base} 65%)`,
        backgroundSize: "200% 100%",
      }}
    >
      {children}
    </span>
  );
}

/** React Bits-style split text: letters rise in one after another. */
export function SplitText({ text, className }: { text: string; className?: string }) {
  const reduce = useReducedMotion();
  let n = 0;
  return (
    <h1 className={className} aria-label={text}>
      {text.split(" ").map((word, w) => (
        <span key={w} aria-hidden className="inline-block whitespace-nowrap">
          {word.split("").map((ch) => {
            const i = n++;
            return (
              <motion.span
                key={i}
                className="inline-block"
                initial={reduce ? false : { y: "0.6em", opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                transition={{ delay: i * 0.03, type: "spring", stiffness: 260, damping: 22 }}
              >
                {ch}
              </motion.span>
            );
          })}
          {"\u00a0"}
        </span>
      ))}
    </h1>
  );
}

/** Aceternity-style text generate effect: words fade in from blur. */
export function TextGenerate({ text, className }: { text: string; className?: string }) {
  const reduce = useReducedMotion();
  const words = text.split(" ");
  return (
    <p className={className}>
      {words.map((w, i) => (
        <motion.span
          key={`${i}-${w}`}
          className="inline"
          initial={reduce ? false : { opacity: 0, filter: "blur(6px)" }}
          animate={{ opacity: 1, filter: "blur(0px)" }}
          transition={{ delay: i * 0.04, duration: 0.35 }}
        >
          {w}{i < words.length - 1 ? " " : ""}
        </motion.span>
      ))}
    </p>
  );
}

/** Aceternity-style moving border around a round button (used for the mic). */
export function MovingBorder({ active, children }: { active: boolean; children: ReactNode }) {
  return (
    <span className="relative inline-flex rounded-full p-[3px]">
      <span
        aria-hidden
        className={cn("absolute inset-0 rounded-full", active ? "animate-spin-slow" : "opacity-60")}
        style={{
          background: active
            ? "conic-gradient(from 0deg, #b23a2b, #f2c14e, #2f8f5b, #b23a2b)"
            : "conic-gradient(from 0deg, #f2c14e, #2f8f5b, #f2c14e)",
        }}
      />
      <span className="relative">{children}</span>
    </span>
  );
}

/** Aceternity-style card spotlight: a soft glow tracks the pointer inside the card. */
export function GlowCard({ children, className }: { children: ReactNode; className?: string }) {
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const bg = useMotionTemplate`radial-gradient(220px circle at ${x}px ${y}px, rgba(47,143,91,0.07), transparent 80%)`;
  return (
    <div
      onMouseMove={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        x.set(e.clientX - r.left);
        y.set(e.clientY - r.top);
      }}
      className={cn("group relative overflow-hidden rounded-2xl border border-soil-600/15 bg-white", className)}
    >
      <motion.div aria-hidden className="pointer-events-none absolute inset-0 opacity-0 transition group-hover:opacity-100" style={{ background: bg }} />
      <div className="relative">{children}</div>
    </div>
  );
}

/** Three bouncing dots while the assistant thinks. */
export function Thinking() {
  return (
    <span className="inline-flex gap-1" aria-label="Thinking">
      {[0, 1, 2].map((i) => (
        <motion.span
          key={i}
          className="size-2 rounded-full bg-leaf-500"
          animate={{ y: [0, -5, 0] }}
          transition={{ repeat: Infinity, duration: 0.8, delay: i * 0.15 }}
        />
      ))}
    </span>
  );
}

/** Live recording timer (seconds). */
export function useSeconds(running: boolean) {
  const [s, setS] = useState(0);
  useEffect(() => {
    if (!running) { setS(0); return; }
    const t = setInterval(() => setS((v) => v + 1), 1000);
    return () => clearInterval(t);
  }, [running]);
  return s;
}
