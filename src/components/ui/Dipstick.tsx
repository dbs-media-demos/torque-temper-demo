"use client";

import { useEffect, useRef, useState } from "react";
import clsx from "clsx";
import { useDeskFx, prefersReducedMotion } from "@/lib/gsap";

/* Blade marks, in SVG units: the oil sits on MIN with nothing open and reaches MAX with every question open. */
const MIN = 268;
const MAX = 150;

/**
 * FAQ: an engine-oil dipstick beside the heading. It slides home as the section scrolls in,
 * the oil wiping up the blade to MIN; each question opened tops it up a notch, and with every
 * answer open it reads full and the handle lights. Decorative: the questions work without it.
 * Reduced motion: the level still follows the answers, without the slide or the easing.
 */
export function Dipstick({ total, className }: { total: number; className?: string }) {
  const ref = useRef<SVGSVGElement>(null);
  const [open, setOpen] = useState(0);

  useEffect(() => {
    const section = ref.current?.closest("section");
    if (!section) return;
    // `toggle` doesn't bubble, so listen in the capture phase
    const count = () => setOpen(section.querySelectorAll("details[open]").length);
    section.addEventListener("toggle", count, true);
    count();
    return () => section.removeEventListener("toggle", count, true);
  }, []);

  useDeskFx(
    ({ gsap }) => {
      const el = ref.current;
      if (!el || prefersReducedMotion()) return;
      gsap
        .timeline({ defaults: { ease: "none" }, scrollTrigger: { trigger: el, start: "top 95%", end: "top 45%", scrub: 0.6 } })
        .fromTo(el.querySelector("[data-stick]"), { y: -70 }, { y: 0, duration: 0.55, ease: "power2.out" }, 0)
        .fromTo(el.querySelector("[data-film]"), { y: 300 - MIN + 8 }, { y: 0, duration: 0.5, ease: "power1.out" }, 0.45);
    },
    { scope: ref },
  );

  const level = Math.min(open, total) / Math.max(total, 1);
  const full = total > 0 && open >= total;
  const notches = Array.from({ length: total + 1 }, (_, i) => MIN - ((MIN - MAX) * i) / Math.max(total, 1));

  return (
    <svg ref={ref} viewBox="-30 -4 100 308" aria-hidden className={clsx("overflow-visible", className)}>
      <defs>
        <clipPath id="dipstick-blade">
          <path d="M14 128 H26 V292 Q26 300 20 300 Q14 300 14 292 Z" />
        </clipPath>
      </defs>
      {/* the guide tube it sits in */}
      <path d="M11 64 H29 M13 64 V72 M27 64 V72" stroke="currentColor" strokeOpacity=".35" strokeWidth="2" fill="none" />
      <g data-stick>
        {/* handle: the ring you pull it out by */}
        <path
          d="M20 52 V40 M8 18 Q8 4 20 4 Q32 4 32 18 Q32 30 20 40 Q8 30 8 18 Z"
          fill="none"
          stroke="currentColor"
          strokeWidth="5"
          strokeLinejoin="round"
          className={clsx("transition-colors duration-500", full ? "text-signal" : "text-fg")}
        />
        <rect x="15" y="50" width="10" height="10" rx="2" fill="currentColor" className={clsx("transition-colors duration-500", full ? "text-signal" : "text-fg")} />
        {/* the rod */}
        <rect x="18.5" y="60" width="3" height="70" fill="currentColor" opacity=".7" />
        {/* the blade, its oil film, the cross-hatch between MIN and MAX */}
        <path d="M14 128 H26 V292 Q26 300 20 300 Q14 300 14 292 Z" fill="currentColor" opacity=".16" />
        <g clipPath="url(#dipstick-blade)">
          <g data-film>
            <g
              className="transition-transform duration-700 ease-[cubic-bezier(0.34,1.4,0.64,1)] motion-reduce:transition-none"
              style={{ transform: `translateY(${-(MIN - MAX) * level}px)` }}
            >
              <rect x="12" y={MIN} width="16" height="320" fill="#ff5b1f" opacity=".9" />
              <rect x="12" y={MIN - 1} width="16" height="2.4" fill="#ffb38f" />
            </g>
          </g>
          {Array.from({ length: 18 }, (_, i) => (
            <path key={i} d={`M14 ${MAX + i * 7 - 6} L26 ${MAX + i * 7 + 6}`} stroke="currentColor" strokeOpacity=".22" strokeWidth=".8" />
          ))}
        </g>
        {notches.map((y, i) => (
          <path
            key={i}
            d={`M${i === 0 || i === total ? 6 : 10} ${y} H${i === 0 || i === total ? 34 : 30}`}
            stroke="currentColor"
            strokeWidth={i === 0 || i === total ? 1.6 : 1}
            className={clsx("transition-colors duration-500", i <= open ? "text-signal" : "text-faint")}
          />
        ))}
        <text x="40" y={MAX + 3.5} className="fill-current font-mono text-[10px] tracking-[0.14em] text-muted">MAX</text>
        <text x="40" y={MIN + 3.5} className="fill-current font-mono text-[10px] tracking-[0.14em] text-muted">MIN</text>
      </g>
    </svg>
  );
}
