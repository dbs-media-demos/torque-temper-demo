"use client";

import { useEffect, useRef, type ReactNode } from "react";
import clsx from "clsx";
import { useDeskFx, prefersReducedMotion, belowFold, isPhone } from "@/lib/gsap";

/*
 * Small shop-floor moments, one per homepage section. All decorative (aria-hidden), all
 * render their resting state first, so reduced motion and no-JS simply show them still.
 */

/** Side-on car silhouette, 64 × 28 units, facing right. Wheels are separate so they can spin. */
export function CarShape({ brake }: { brake?: boolean }) {
  return (
    <>
      <path
        d="M4 20 V15.5 Q4.6 12.4 9.5 11.8 L18.5 11 L24.5 5.6 Q26.2 4.2 29 4.2 H41 Q43.8 4.2 45.8 6 L51 11 L58 12 Q61 12.6 61 15.6 V20 Z"
        fill="currentColor"
      />
      <path d="M25.6 10.4 L29.4 6.6 H35 V10.4 Z M37 6.6 H41 Q42.4 6.6 43.4 7.5 L46.6 10.4 H37 Z" fill="var(--bg)" opacity=".75" />
      {brake !== undefined && <rect data-brake x="3" y="13.2" width="2.6" height="2.6" rx=".6" fill="#ff3b30" opacity={brake ? 1 : 0.25} />}
      {[16, 49].map((x) => (
        <g key={x} data-wheel={x}>
          <circle cx={x} cy="21" r="4.6" fill="currentColor" stroke="var(--bg)" strokeWidth="1.2" />
          <circle cx={x} cy="21" r="1.5" fill="var(--bg)" />
          <path d={`M${x} 17.6 V19.4 M${x} 22.6 V24.4`} stroke="var(--bg)" strokeWidth=".9" />
        </g>
      ))}
    </>
  );
}

/**
 * "What we fix": a ratchet on a hex bolt that clicks round, 30° at a time, as the section
 * scrolls past. Each click lights one more mark on the torque dial.
 */
export function Ratchet({ className }: { className?: string }) {
  const ref = useRef<SVGSVGElement>(null);

  useDeskFx(
    ({ gsap, ScrollTrigger }) => {
      const el = ref.current;
      if (!el || prefersReducedMotion()) return;
      const head = el.querySelector("[data-head]");
      const ticks = el.querySelectorAll<SVGLineElement>("[data-tick]");
      let at = -1;
      const click = (n: number) => {
        if (n === at) return;
        at = n;
        gsap.to(head, { rotate: n * 30, svgOrigin: "60 60", duration: 0.32, ease: "back.out(3)", overwrite: true });
        ticks.forEach((t, i) => t.classList.toggle("text-signal", i < n));
      };
      click(0);
      ScrollTrigger.create({
        trigger: el.closest("section") ?? el,
        start: "top 80%",
        end: "bottom 30%",
        onUpdate: (self) => click(Math.round(self.progress * 12)),
      });
    },
    { scope: ref },
  );

  return (
    <svg ref={ref} viewBox="0 0 120 120" className={className} aria-hidden>
      <circle cx="60" cy="60" r="54" fill="none" stroke="currentColor" strokeOpacity=".18" />
      {Array.from({ length: 12 }, (_, i) => (
        <line
          key={i}
          data-tick
          x1="60"
          y1="3"
          x2="60"
          y2={i % 3 ? 10 : 13}
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          className="text-faint transition-colors duration-300"
          transform={`rotate(${(i + 1) * 30} 60 60)`}
        />
      ))}
      <g data-head>
        {/* Box-end wrench round the bolt */}
        <path d="M74 54 H104 Q109 54 109 60 Q109 66 104 66 H74 Z" fill="currentColor" />
        <circle cx="60" cy="60" r="17" fill="none" stroke="currentColor" strokeWidth="7" />
        <polygon points="60,49 69.5,54.5 69.5,65.5 60,71 50.5,65.5 50.5,54.5" fill="#ff5b1f" />
        <circle cx="60" cy="60" r="3.2" fill="var(--bg)" />
        <circle cx="101" cy="60" r="2.4" fill="var(--bg)" />
      </g>
    </svg>
  );
}

/**
 * Reviews: a speedometer for the rating. On first view the needle does the ignition sweep,
 * up to the stop and back down, then settles on the real score.
 */
export function RatingGauge({ value, className }: { value: number; className?: string }) {
  const ref = useRef<SVGSVGElement>(null);
  const angle = (v: number) => -90 + (Math.min(Math.max(v, 0), 5) / 5) * 180;

  useDeskFx(
    ({ gsap, ScrollTrigger }) => {
      const el = ref.current;
      if (!el || prefersReducedMotion()) return;
      const needle = el.querySelector("[data-needle]");
      gsap.set(needle, { rotate: -90, svgOrigin: "50 50" });
      ScrollTrigger.create({
        trigger: el,
        start: "top 88%",
        once: true,
        onEnter: () =>
          gsap
            .timeline()
            .to(needle, { rotate: 90, duration: 0.55, ease: "power2.in", svgOrigin: "50 50" })
            .to(needle, { rotate: angle(value), duration: 1.1, ease: "elastic.out(1, 0.55)", svgOrigin: "50 50" }, "+=0.08"),
      });
    },
    { scope: ref },
  );

  // Phones, the niche touch: the same sweep once, without GSAP, starting from the resting needle.
  useEffect(() => {
    const el = ref.current;
    const needle = el?.querySelector<SVGGElement>("[data-needle]");
    if (!el || !needle || !isPhone() || prefersReducedMotion()) return;
    const rest = `rotate(${angle(value)}deg)`;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        io.disconnect();
        needle.style.transformOrigin = "50px 50px";
        needle.animate(
          [
            { transform: rest, easing: "cubic-bezier(0.5, 0, 0.75, 0)" },
            { transform: "rotate(90deg)", offset: 0.34, easing: "cubic-bezier(0.16, 1, 0.3, 1)" },
            { transform: rest },
          ],
          { duration: 1500 },
        );
      },
      { threshold: 1 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [value]);

  return (
    <svg ref={ref} viewBox="0 0 100 58" className={className} aria-hidden>
      <path d="M8 50 A42 42 0 0 1 92 50" fill="none" stroke="currentColor" strokeOpacity=".2" strokeWidth="5" strokeLinecap="round" />
      <path d="M72.4 13.6 A42 42 0 0 1 92 50" fill="none" stroke="#ff5b1f" strokeWidth="5" strokeLinecap="round" />
      {Array.from({ length: 6 }, (_, i) => (
        <line key={i} x1="50" y1="15" x2="50" y2="21" stroke="currentColor" strokeOpacity=".55" strokeWidth="1.6" transform={`rotate(${-90 + i * 36} 50 50)`} />
      ))}
      <g data-needle transform={`rotate(${angle(value)} 50 50)`}>
        <path d="M50 18 L52.2 50 H47.8 Z" fill="#ff5b1f" />
      </g>
      <circle cx="50" cy="50" r="4.5" fill="currentColor" />
    </svg>
  );
}

/**
 * Map: a car drives in along the kerb, wheels turning, and parks at the shop's pin with a
 * tap of the brake lights. Sits under the map, never over it (the map keeps its attribution).
 */
export function DriveIn({ className }: { className?: string }) {
  const ref = useRef<HTMLDivElement>(null);

  useDeskFx(
    ({ gsap, ScrollTrigger }) => {
      const el = ref.current;
      if (!el || prefersReducedMotion() || !belowFold(el)) return;
      const car = el.querySelector<HTMLElement>("[data-car]");
      const brake = el.querySelector("[data-brake]");
      if (!car) return;
      const distance = car.offsetLeft + car.offsetWidth;
      // 64 px car ↔ 64 units, wheel radius 4.6 → one turn every ~29 px
      const turns = (distance / (2 * Math.PI * 4.6)) * 360;
      gsap.set(car, { x: -distance });
      const wheels = el.querySelectorAll<SVGGElement>("[data-wheel]");
      wheels.forEach((w) => gsap.set(w, { svgOrigin: `${w.dataset.wheel} 21`, rotate: -turns }));
      ScrollTrigger.create({
        trigger: el,
        start: "top 92%",
        once: true,
        onEnter: () => {
          const tl = gsap.timeline();
          tl.to(car, { x: 0, duration: 2.2, ease: "power3.out" }, 0);
          tl.to(wheels, { rotate: 0, duration: 2.2, ease: "power3.out" }, 0);
          tl.fromTo(brake, { opacity: 0.25 }, { opacity: 1, duration: 0.14, repeat: 3, yoyo: true, ease: "none" }, 1.6);
        },
      });
    },
    { scope: ref },
  );

  return (
    <div ref={ref} aria-hidden className={clsx("relative h-12 overflow-hidden", className)}>
      <span className="absolute inset-x-0 bottom-[7px] border-b border-dashed border-line-strong" />
      <div data-car className="absolute bottom-[8px] right-[calc(6%+2.25rem)] w-16 text-fg">
        <svg viewBox="0 0 64 28" className="block w-full overflow-visible">
          <CarShape brake={false} />
        </svg>
      </div>
      {/* Shop pin */}
      <svg viewBox="0 0 24 32" className="absolute bottom-[6px] right-[6%] w-6 text-signal">
        <path d="M12 31 C12 31 2 19.5 2 11.5 A10 10 0 0 1 22 11.5 C22 19.5 12 31 12 31 Z" fill="currentColor" />
        <circle cx="12" cy="11.5" r="3.6" fill="var(--bg)" />
      </svg>
    </div>
  );
}

/**
 * Prices: the warranty seal is a tyre. It rolls in from the left on first view, the
 * rotation matched to the distance so it never skids.
 */
export function RollIn({ children, className }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);

  useDeskFx(
    ({ gsap, ScrollTrigger }) => {
      const el = ref.current;
      if (!el || prefersReducedMotion() || !belowFold(el)) return;
      const distance = Math.min(el.getBoundingClientRect().left + el.offsetWidth, window.innerWidth * 0.6);
      const turn = (distance / (Math.PI * el.offsetWidth)) * 360;
      gsap.set(el, { x: -distance, rotate: -turn, opacity: 0 });
      ScrollTrigger.create({
        trigger: el,
        start: "top 90%",
        once: true,
        onEnter: () => gsap.to(el, { x: 0, rotate: 0, opacity: 1, duration: 1.8, ease: "power3.out" }),
      });
    },
    { scope: ref },
  );

  return (
    <div ref={ref} className={className}>
      {children}
    </div>
  );
}

/**
 * CTA: an amber check-engine lamp glowing on the dash. Reach for a button and it goes out.
 * Pure CSS (the section is the `cta` group).
 */
export function WarningLamp({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 48 32"
      aria-hidden
      className={clsx(
        "text-[#ffb020] transition-[color,filter] duration-500 [filter:drop-shadow(0_0_10px_rgba(255,176,32,0.75))] animate-[lamp_2.8s_ease-in-out_infinite] phone:animate-none",
        "group-has-[a:hover]/cta:animate-none group-has-[a:hover]/cta:text-chalk/25 group-has-[a:hover]/cta:[filter:none]",
        "group-has-[a:focus-visible]/cta:animate-none group-has-[a:focus-visible]/cta:text-chalk/25 group-has-[a:focus-visible]/cta:[filter:none]",
        className,
      )}
    >
      {/* Engine outline, the ISO check-engine symbol */}
      <path
        d="M9 10 H15 V7 H12 V4 H26 V7 H22 V10 H30 L34 14 H37 V10 H41 V25 H37 V21 H34 V27 H17 L13 23 H9 V19 H5 V27 H2 V12 H5 V16 H9 Z"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/**
 * Amenities: the courtesy shuttle. As the section scrolls in it pulls up to its stop, wheels
 * turning, taps the brakes, and its sliding door rolls back on a lit cabin. Scrubbed to the
 * scroll, so scrolling back reverses it. The resting state (parked, door open) is the markup,
 * so phones, reduced motion and no JS simply show it there.
 */
export function ShuttleVan({ className }: { className?: string }) {
  const ref = useRef<HTMLDivElement>(null);

  useDeskFx(
    ({ gsap }) => {
      const el = ref.current;
      if (!el || prefersReducedMotion()) return;
      const van = el.querySelector<HTMLElement>("[data-van]");
      const door = el.querySelector("[data-door]");
      const cabin = el.querySelector("[data-cabin]");
      const brake = el.querySelector("[data-brake]");
      const wheels = el.querySelectorAll<SVGGElement>("[data-wheel]");
      if (!van) return;
      const distance = van.offsetLeft + van.offsetWidth + 8;
      // 96 units ↔ the van's width; wheel radius 6 units
      const r = (6 * van.offsetWidth) / 96;
      const turns = (distance / (2 * Math.PI * r)) * 360;
      wheels.forEach((w) => gsap.set(w, { svgOrigin: `${w.dataset.wheel} 35` }));
      gsap
        .timeline({
          defaults: { ease: "none" },
          scrollTrigger: { trigger: el, start: "top 98%", end: "top 40%", scrub: 0.6 },
        })
        .fromTo(van, { x: -distance }, { x: 0, duration: 0.6, ease: "power2.out" }, 0)
        .fromTo(wheels, { rotate: -turns }, { rotate: 0, duration: 0.6, ease: "power2.out" }, 0)
        .fromTo(brake, { opacity: 0.25 }, { opacity: 1, duration: 0.04, repeat: 1, yoyo: true }, 0.52)
        .fromTo(door, { x: 0 }, { x: -18, duration: 0.3, ease: "power1.inOut" }, 0.66)
        .fromTo(cabin, { opacity: 0 }, { opacity: 0.55, duration: 0.24 }, 0.7);
    },
    { scope: ref },
  );

  return (
    <div ref={ref} aria-hidden className={clsx("relative h-[6.5rem] overflow-hidden", className)}>
      {/* kerb */}
      <span className="absolute inset-x-0 bottom-[5px] border-b border-dashed border-line-strong" />
      {/* the shuttle stop */}
      <svg viewBox="0 0 14 44" className="absolute bottom-[5px] right-1 h-[5.5rem] text-signal">
        <path d="M7 44 V12" stroke="currentColor" strokeOpacity=".7" strokeWidth="1.4" />
        <rect x="1" y="1" width="12" height="12" rx="1.5" fill="currentColor" />
        <path d="M4 9.5 V5 Q4 3.8 5.2 3.8 H8.8 Q10 3.8 10 5 V9.5 M4 7 H10" fill="none" stroke="var(--bg)" strokeWidth="1.1" />
      </svg>
      <div data-van className="absolute bottom-[5px] right-10 w-[min(13rem,64%)] text-fg">
        <svg viewBox="0 0 96 42" className="block w-full overflow-visible">
          {/* high-roof van, facing right */}
          <path d="M4 35 V10 Q4 5 9 5 H63 Q67 5 70 8 L81 19 Q90 20.5 92 24 V35 Z" fill="currentColor" />
          {/* cab glass and the rear windows */}
          <path d="M67 10 L77 20 H67 Z" fill="var(--bg)" opacity=".75" />
          <rect x="9" y="10" width="11" height="7" rx="1" fill="var(--bg)" opacity=".75" />
          {/* the doorway, lit once the door is back */}
          <rect x="41" y="9" width="19" height="25" fill="var(--bg)" />
          <rect data-cabin x="41" y="9" width="19" height="25" fill="#ff5b1f" opacity=".55" />
          <path d="M45 30 H57 V25 Q57 22 54 22 H48 Q45 22 45 25 Z" fill="var(--bg)" opacity=".85" />
          {/* sliding door on its rail */}
          <g data-door transform="translate(-18 0)">
            <rect x="41" y="9" width="19" height="25" fill="currentColor" stroke="var(--bg)" strokeWidth=".8" />
            <rect x="44" y="12" width="13" height="7" rx="1" fill="var(--bg)" opacity=".75" />
            <rect x="43" y="22" width="4" height="1.4" rx=".7" fill="var(--bg)" />
          </g>
          <path d="M41 9.5 H64" stroke="var(--bg)" strokeWidth=".8" opacity=".6" />
          <rect x="4" y="26" width="88" height="1.6" fill="#ff5b1f" />
          <rect data-brake x="3" y="20" width="2.4" height="4" rx=".6" fill="#ff3b30" opacity=".25" />
          <rect x="89.5" y="22" width="2.5" height="2.2" rx=".6" fill="var(--bg)" opacity=".8" />
          {[20, 74].map((x) => (
            <g key={x} data-wheel={x}>
              <circle cx={x} cy="35" r="6" fill="currentColor" stroke="var(--bg)" strokeWidth="1.4" />
              <circle cx={x} cy="35" r="2" fill="var(--bg)" />
              <path d={`M${x} 30.6 V33 M${x} 37 V39.4`} stroke="var(--bg)" strokeWidth="1" />
            </g>
          ))}
        </svg>
      </div>
    </div>
  );
}
