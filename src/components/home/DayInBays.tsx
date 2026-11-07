"use client";

import Image from "next/image";
import { useRef } from "react";
import clsx from "clsx";
import { useDeskFx, prefersReducedMotion } from "@/lib/gsap";
import type { dayInTheBays } from "@/content/general";
import { Eyebrow } from "@/components/ui/Bits";
import { useBiz, useT } from "@/components/preview/BizContext";
import { scrub } from "@/lib/biz";
import { CarShape } from "@/components/ui/ShopTouches";

/** Lift travel: up by mid-morning, held all day, back down for the evening pickup. */
const buildLift = (tl: gsap.core.Timeline) =>
  tl
    .to("[data-lift]", { y: -17, duration: 0.18, ease: "power2.inOut" }, 0.04)
    .to("[data-lift]", { y: 0, duration: 0.18, ease: "power2.inOut" }, 0.8)
    .to({}, { duration: 0.02 });

/** "07:30" → "7:30", "18:00" → "6:00" (the heading's style); Serbian keeps 24h ("18:00") */
const clock = (t: string, h24: boolean) => {
  const [h, m] = t.split(":").map(Number);
  return `${h24 ? h : h % 12 === 0 ? 12 : h % 12}:${String(m).padStart(2, "0")}`;
};

/**
 * "A day in the bays": 7:30 am → 6:00 pm as a pinned horizontal film strip on desktop,
 * a native swipeable rail (scroll-snap) on touch. A two-post lift raises the car through the
 * day and lowers it at close, following the strip on desktop and the swipe on phones.
 */
export function DayInBays({ frames, className }: { frames: typeof dayInTheBays; className?: string }) {
  const biz = useBiz();
  const t = useT();
  const h24 = biz.lang === "sr";
  // A preview shows the business's own weekday hours
  const weekday = biz.hours?.slice(1, 6).find((h) => h.open && h.close);
  const allDay = weekday?.open === "00:00" && weekday?.close === "23:59";
  const root = useRef<HTMLElement>(null);
  const track = useRef<HTMLDivElement>(null);

  useDeskFx(
    ({ gsap }) => {
      const el = root.current;
      const t = track.current;
      if (!el || !t || prefersReducedMotion()) return;
      const mm = gsap.matchMedia();
      mm.add("(min-width: 1024px) and (hover: hover)", () => {
        const distance = () => t.scrollWidth - window.innerWidth;
        const tween = gsap.to(t, {
          x: () => -distance(),
          ease: "none",
          scrollTrigger: { trigger: el, start: "top top", end: () => `+=${distance()}`, scrub: 0.6, pin: true, invalidateOnRefresh: true },
        });
        gsap.utils.toArray<HTMLElement>("[data-frame-img]", t).forEach((img) => {
          gsap.fromTo(img, { xPercent: -12 }, { xPercent: 12, ease: "none", scrollTrigger: { trigger: img.parentElement, containerAnimation: tween, start: "left right", end: "right left", scrub: true } });
        });
        gsap.fromTo("[data-clock-hand]", { rotate: -135 }, { rotate: 225, ease: "none", scrollTrigger: { trigger: el, start: "top top", end: () => `+=${distance()}`, scrub: 0.6 } });
        buildLift(gsap.timeline({ scrollTrigger: { trigger: el, start: "top top", end: () => `+=${distance()}`, scrub: 0.6 } }));
      });
      mm.add("(max-width: 1023px), (hover: none)", () => {
        const lift = buildLift(gsap.timeline({ paused: true }));
        const onScroll = () => {
          const max = t.scrollWidth - t.clientWidth;
          gsap.to(lift, { progress: max > 0 ? t.scrollLeft / max : 0, duration: 0.5, ease: "power2.out", overwrite: true });
        };
        t.addEventListener("scroll", onScroll, { passive: true });
        return () => t.removeEventListener("scroll", onScroll);
      });
      return () => mm.revert();
    },
    { scope: root },
  );

  return (
    <section ref={root} aria-labelledby="day-title" className={clsx("theme-dark relative overflow-hidden py-20 desk:lg:flex desk:lg:h-screen desk:lg:flex-col desk:lg:justify-center desk:lg:py-0", className)}>
      <div className="wrap flex items-end justify-between gap-8">
        <div>
          <Eyebrow>{t("A day in the bays")}</Eyebrow>
          <h2 id="day-title" className="t-h2 mt-5 max-md:mt-3">
            {!biz.preview
              ? "7:30 to 6:00"
              : allDay
                ? t("Day and night")
                : weekday
                  ? t("{open} to {close}", { open: clock(weekday.open!, h24), close: clock(weekday.close!, h24) })
                  : t("Open to close")}
            <span className="text-signal">.</span>
            <br />
            {t("Nothing hidden.")}
          </h2>
        </div>
        <div className="flex shrink-0 items-end gap-6">
        <svg viewBox="0 0 80 60" className="w-20 text-muted lg:w-24" aria-hidden>
          {/* Two-post lift: posts, the car on its arms, the bay floor */}
          <rect x="2" y="10" width="4" height="46" rx="1" fill="currentColor" />
          <rect x="74" y="10" width="4" height="46" rx="1" fill="currentColor" />
          <g data-lift>
            <path d="M6 52 H16 M64 52 H74" stroke="#ff5b1f" strokeWidth="2" />
            <svg x="8" y="31" width="64" height="28" viewBox="0 0 64 28" className="text-fg">
              <CarShape />
            </svg>
          </g>
          <path d="M0 57 H80" stroke="currentColor" strokeWidth="1.2" />
        </svg>
        <svg viewBox="0 0 80 80" className="hidden size-20 shrink-0 text-muted lg:block" aria-hidden>
          <circle cx="40" cy="40" r="36" fill="none" stroke="currentColor" strokeWidth="1.2" />
          {Array.from({ length: 12 }, (_, i) => (
            <line key={i} x1="40" y1="7" x2="40" y2={i % 3 ? 11 : 14} stroke="currentColor" strokeWidth="1.2" transform={`rotate(${i * 30} 40 40)`} />
          ))}
          <line data-clock-hand x1="40" y1="40" x2="40" y2="14" stroke="#ff5b1f" strokeWidth="2" style={{ transformOrigin: "40px 40px" }} />
          <circle cx="40" cy="40" r="2.5" fill="#ff5b1f" />
        </svg>
        </div>
      </div>

      <div
        ref={track}
        className="no-scrollbar mt-12 flex snap-x snap-mandatory gap-4 overflow-x-auto overscroll-x-contain px-[var(--gutter)] [scroll-padding-inline:var(--gutter)] [touch-action:pan-x_pan-y] max-md:gap-3 lg:mt-14 desk:lg:w-max desk:lg:snap-none desk:lg:gap-6 desk:lg:overflow-visible"
      >
        {frames.map((f, i) => (
          <figure key={f.time} className="relative w-[62vw] shrink-0 snap-start sm:w-[46vw] lg:w-[34vw] xl:w-[30vw]">
            <div className="relative aspect-[4/5] overflow-hidden bg-graphite max-sm:aspect-[3/2] lg:aspect-[5/6]" data-cursor="Drag">
              <Image data-frame-img src={f.image} alt={t(f.alt)} fill sizes="(min-width: 1024px) 34vw, (min-width: 640px) 46vw, 62vw" quality={60} className="scale-[1.25] object-cover phone:scale-100" />
              <span className="absolute left-4 top-4 bg-asphalt/80 px-2.5 py-1.5 font-mono text-xs uppercase tracking-[0.14em] text-chalk backdrop-blur phone:backdrop-blur-none max-md:left-2.5 max-md:top-2.5 max-md:text-[0.66rem]">
                {t(f.time)}
              </span>
            </div>
            <figcaption className="mt-5 flex gap-4 max-md:mt-3 max-md:gap-2.5">
              <span className="font-mono text-xs text-faint">0{i + 1}</span>
              <span>
                <span className="t-h3 block">{t(f.title)}</span>
                <span className="mt-2 block max-w-xs text-sm text-muted max-md:mt-1 max-md:leading-snug">{scrub(t(f.text), biz)}</span>
              </span>
            </figcaption>
          </figure>
        ))}
        <div aria-hidden className="w-[var(--gutter)] shrink-0 lg:w-[10vw]" />
      </div>
    </section>
  );
}
