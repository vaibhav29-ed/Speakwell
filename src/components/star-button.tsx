"use client";

import { useState } from "react";
import { motion, useReducedMotion } from "motion/react";

const EASE_OUT = [0.23, 1, 0.32, 1] as const;
const STAR =
  "M12 3.2l2.63 5.33 5.88.86-4.26 4.15 1 5.86L12 16.63l-5.25 2.77 1-5.86-4.25-4.15 5.88-.86Z";
const SPIN = { duration: 0.6, ease: EASE_OUT } as const;
const SPARKS = 8;
// GitHub's own star yellow (Primer --button-star-iconColor). A raw colour on
// purpose: it is the brand meaning of "starred", so it is data here.
const STAR_YELLOW = "light-dark(#eac54f, #e3b341)";
const SPARK = { duration: 0.42, ease: EASE_OUT } as const;

// Fixed, so server and client agree; offset half a step so no spark lines
// up with a star point and gets hidden behind it.
const SPARK_ANGLES = Array.from(
  { length: SPARKS },
  (_, i) => (i * 360) / SPARKS + 360 / SPARKS / 2,
);

export function StarButton() {
  const reduceMotion = useReducedMotion();
  const [burst, setBurst] = useState(0);

  return (
    <a
      className="repo-star"
      href="https://github.com/vaibhav20-ed/speakwell"
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Star Speakwell on GitHub (opens in a new tab)"
      title="Star Speakwell on GitHub"
      onClick={() => setBurst((value) => value + 1)}
    >
      <span className="relative" aria-hidden="true">
        {!reduceMotion && burst > 0 && <Sparks key={burst} />}
        <motion.svg
          viewBox="0 0 24 24"
          fill={STAR_YELLOW}
          stroke="#aa7600"
          strokeWidth={1.75}
          strokeLinejoin="round"
          animate={{ rotate: reduceMotion ? 0 : burst * 360 }}
          transition={SPIN}
        >
          <path d={STAR} />
        </motion.svg>
      </span>
      <span>Star</span>
    </a>
  );
}

function Sparks() {
  return SPARK_ANGLES.map((angle) => (
    // The wrapper holds the angle; the line only ever travels along its own
    // axis, so the transform stays a simple translate plus scale.
    <span
      key={angle}
      className="absolute inset-0"
      style={{ rotate: `${angle}deg` }}
    >
      <motion.span
        className="absolute top-1/2 left-1/2 -ml-[0.75px] h-[5px] w-[1.5px] origin-bottom rounded-full"
        style={{ backgroundColor: STAR_YELLOW }}
        // Leaves from just outside the star's points and shrinks as it goes,
        // so it reads as a spark flying off rather than a line sliding.
        initial={{ y: -12, scaleY: 1, opacity: 1 }}
        animate={{ y: -17, scaleY: 0.2, opacity: [1, 1, 0] }}
        transition={{
          ...SPARK,
          // Waits for the spin to get going, so the star seems to throw them.
          delay: 0.05,
          opacity: { ...SPARK, delay: 0.05, times: [0, 0.4, 1] },
        }}
      />
    </span>
  ));
}
