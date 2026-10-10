"use client";

import { useLayoutEffect, useRef } from "react";
import { LOGO_SVG } from "./kayalFoodsLogo";

const SEEN_KEY = "kayal-order-logo-drawn";

// Same draw order and timing as the main site's load curtain
// (components/motion/LoadCurtain.tsx): paths are grouped by what they depict,
// in the SVG's document order. Wordmark letters are [colour, highlight] pairs.
const GROUPS: { name: string; start: number; end: number; stagger: number; draw: number; pairGap?: number }[] = [
  { name: "wordmark", start: 24, end: 33, stagger: 0.16, draw: 0.28, pairGap: 0.08 },
  { name: "wave", start: 21, end: 23, stagger: 0.08, draw: 0.3 },
  { name: "palmFrond", start: 0, end: 8, stagger: 0.025, draw: 0.18 },
  { name: "palmTrunk", start: 9, end: 20, stagger: 0.015, draw: 0.14 },
  { name: "trademark", start: 34, end: 35, stagger: 0.04, draw: 0.16 },
  { name: "lagoonLabel", start: 36, end: 41, stagger: 0.025, draw: 0.16 },
  { name: "foodsLabel", start: 42, end: 46, stagger: 0.025, draw: 0.16 },
];
const GROUP_GAP = 0.06;
const START = 0.25;

/**
 * Kayal Foods logo that draws itself stroke by stroke, then fills in — once
 * per browser session (afterwards, and for reduced-motion users, it is simply
 * shown). Uses the Web Animations API, no animation library.
 */
export default function HeroLogo({ className = "" }: { className?: string }) {
  const ref = useRef<HTMLDivElement>(null);

  // Layout effect: hide the paths before the first paint, so the finished
  // logo never flashes before it draws.
  useLayoutEffect(() => {
    const root = ref.current;
    if (!root) return;
    let seen = false;
    try {
      seen = sessionStorage.getItem(SEEN_KEY) === "1";
    } catch {
      /* storage blocked: just animate */
    }
    if (seen || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const paths = Array.from(root.querySelectorAll("path"));
    const plan: { p: SVGPathElement; t: number; draw: number }[] = [];
    let cursor = START;
    for (const g of GROUPS) {
      const members = paths.slice(g.start, g.end + 1);
      if (g.name === "wordmark") {
        for (let i = 0; i < members.length; i += 2) {
          const base = cursor + (i / 2) * g.stagger;
          plan.push({ p: members[i], t: base, draw: g.draw });
          if (members[i + 1]) plan.push({ p: members[i + 1], t: base + (g.pairGap ?? 0.1), draw: g.draw });
        }
        cursor += (members.length / 2 - 1) * g.stagger + (g.pairGap ?? 0.1) + g.draw + GROUP_GAP;
      } else {
        members.forEach((p, i) => plan.push({ p, t: cursor + i * g.stagger, draw: g.draw }));
        cursor += (members.length - 1) * g.stagger + g.draw + GROUP_GAP;
      }
    }

    const animations: Animation[] = [];
    for (const { p, t, draw } of plan) {
      const fill = p.getAttribute("fill") || "#fff";
      let len = 400;
      let width = 3;
      try {
        len = p.getTotalLength();
        const box = p.getBBox();
        width = Math.min(7, Math.max(1.5, Math.sqrt(box.width * box.height) / 55));
      } catch {
        /* keep defaults */
      }
      Object.assign(p.style, {
        stroke: fill,
        strokeWidth: String(width),
        strokeDasharray: String(len),
        strokeLinecap: "round",
        strokeLinejoin: "round",
      });
      const ms = (s: number) => s * 1000;
      animations.push(
        p.animate([{ opacity: 0 }, { opacity: 1 }], { delay: ms(t), duration: 1, fill: "both" }),
        p.animate([{ strokeDashoffset: len }, { strokeDashoffset: 0 }], { delay: ms(t), duration: ms(draw), easing: "ease-in-out", fill: "both" }),
        p.animate(
          [
            { fillOpacity: 0, strokeOpacity: 1 },
            { fillOpacity: 1, strokeOpacity: 0 },
          ],
          { delay: ms(t + draw * 0.6), duration: 400, easing: "ease-out", fill: "both" },
        ),
      );
    }

    // Leave the plain SVG behind (crisp, no inline styles) whether the
    // animation completed or the page moved on.
    let done = false;
    const cleanUp = () => {
      if (done) return;
      done = true;
      animations.forEach((a) => a.cancel());
      paths.forEach((p) => p.removeAttribute("style"));
    };
    Promise.all(animations.map((a) => a.finished)).then(() => {
      try {
        sessionStorage.setItem(SEEN_KEY, "1");
      } catch {
        /* ignore */
      }
      cleanUp();
    }, () => {});
    return cleanUp;
  }, []);

  return (
    <div
      ref={ref}
      role="img"
      aria-label="Kayal Foods"
      className={`hero-logo [&_svg]:block [&_svg]:h-auto [&_svg]:w-full ${className}`}
      dangerouslySetInnerHTML={{ __html: LOGO_SVG }}
    />
  );
}
