import { useEffect, useState } from "react";
import { motion, useReducedMotion } from "motion/react";

export type FaceMood = "idle" | "listening" | "thinking";

/**
 * Akua, the app's mascot: a round sun-coloured seedling face.
 * Idle: blinks and sways. Listening: leans in with sound rings. Thinking: eyes look up.
 */
export function AkuafoFace({ mood = "idle", size = 168 }: { mood?: FaceMood; size?: number }) {
  const reduce = useReducedMotion();
  const [blink, setBlink] = useState(false);

  useEffect(() => {
    if (reduce) return;
    let t: ReturnType<typeof setTimeout>;
    const loop = () => {
      t = setTimeout(() => {
        setBlink(true);
        setTimeout(() => setBlink(false), 140);
        loop();
      }, 2200 + Math.random() * 2400);
    };
    loop();
    return () => clearTimeout(t);
  }, [reduce]);

  const look = mood === "thinking" ? { x: 3, y: -5 } : { x: 0, y: 0 };
  const eyeH = blink ? 1.5 : 11;

  return (
    <motion.div
      className="relative"
      style={{ width: size, height: size * 1.12 }}
      initial={reduce ? false : { scale: 0.3, y: 40, opacity: 0 }}
      animate={{ scale: 1, y: 0, opacity: 1 }}
      transition={{ type: "spring", stiffness: 220, damping: 14, delay: 0.1 }}
      aria-hidden
    >
      {mood === "listening" &&
        [0, 1, 2].map((i) => (
          <motion.span
            key={i}
            className="absolute inset-x-0 bottom-0 mx-auto rounded-full border-2 border-leaf-500/40"
            style={{ width: size, height: size }}
            initial={{ scale: 0.9, opacity: 0.7 }}
            animate={{ scale: 1.45, opacity: 0 }}
            transition={{ duration: 1.8, repeat: Infinity, delay: i * 0.6, ease: "easeOut" }}
          />
        ))}
      <motion.svg
        viewBox="0 0 160 180"
        width={size}
        height={size * 1.12}
        animate={
          reduce
            ? undefined
            : mood === "listening"
              ? { rotate: [0, -3, 0], scale: [1, 1.04, 1] }
              : { rotate: [0, 2, 0, -2, 0], y: [0, -3, 0] }
        }
        transition={{ duration: mood === "listening" ? 1.2 : 5, repeat: Infinity, ease: "easeInOut" }}
        style={{ originY: 1 }}
      >
        {/* sprout */}
        <motion.g
          style={{ originX: "80px", originY: "40px" }}
          animate={reduce ? undefined : { rotate: [-6, 6, -6] }}
          transition={{ duration: 3.2, repeat: Infinity, ease: "easeInOut" }}
        >
          <path d="M80 44 C80 30 80 22 80 14" stroke="#145c3f" strokeWidth="5" strokeLinecap="round" fill="none" />
          <path d="M80 26 C66 10 48 12 44 20 C56 30 70 30 80 26Z" fill="#2f8f5b" />
          <path d="M80 20 C92 4 112 6 116 14 C104 26 90 26 80 20Z" fill="#8fd19e" />
        </motion.g>
        {/* shadow */}
        <ellipse cx="80" cy="172" rx="44" ry="6" fill="#1a120b" opacity="0.12" />
        {/* head */}
        <circle cx="80" cy="104" r="62" fill="#f2c14e" />
        <circle cx="80" cy="104" r="62" fill="url(#shade)" />
        <path d="M38 78 A54 54 0 0 1 98 48" stroke="#fffaf0" strokeOpacity="0.55" strokeWidth="6" strokeLinecap="round" fill="none" />
        {/* cheeks */}
        <ellipse cx="46" cy="118" rx="10" ry="6" fill="#e0784a" opacity="0.35" />
        <ellipse cx="114" cy="118" rx="10" ry="6" fill="#e0784a" opacity="0.35" />
        {/* eyes */}
        <motion.g animate={look} transition={{ type: "spring", stiffness: 120, damping: 12 }}>
          <rect x="54" y={98 - eyeH / 2} width="12" height={eyeH} rx="6" fill="#1a120b" />
          <rect x="94" y={98 - eyeH / 2} width="12" height={eyeH} rx="6" fill="#1a120b" />
          {!blink && (
            <>
              <circle cx="63" cy="95" r="2.2" fill="#fffaf0" />
              <circle cx="103" cy="95" r="2.2" fill="#fffaf0" />
            </>
          )}
        </motion.g>
        {/* mouth */}
        {mood === "listening" ? (
          <motion.ellipse
            cx="80"
            cy="128"
            rx="9"
            fill="#3b2a1c"
            animate={{ ry: [5, 8, 5] }}
            transition={{ duration: 0.9, repeat: Infinity }}
          />
        ) : mood === "thinking" ? (
          <path d="M70 130 Q80 126 90 130" stroke="#3b2a1c" strokeWidth="5" strokeLinecap="round" fill="none" />
        ) : (
          <path d="M64 124 Q80 140 96 124" stroke="#3b2a1c" strokeWidth="5" strokeLinecap="round" fill="none" />
        )}
        <defs>
          <radialGradient id="shade" cx="35%" cy="30%" r="80%">
            <stop offset="60%" stopColor="#f2c14e" stopOpacity="0" />
            <stop offset="100%" stopColor="#c98a1e" stopOpacity="0.45" />
          </radialGradient>
        </defs>
      </motion.svg>
    </motion.div>
  );
}
