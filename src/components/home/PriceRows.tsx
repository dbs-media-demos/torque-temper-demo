"use client";

import { useRef } from "react";
import Link from "next/link";
import { Reveal } from "@/components/ui/Reveal";
import { ArrowUpRight } from "@/components/ui/Icons";
import { useDeskFx, prefersReducedMotion } from "@/lib/gsap";

export type PriceRow = { job: string; price: string; slug: string };

/** A price whose digits sit on one-step reels: at rest they show the real price. */
function TickPrice({ value }: { value: string }) {
  return (
    <span className="font-mono text-lg max-md:whitespace-nowrap max-md:text-[0.8125rem]">
      <span className="sr-only">{value}</span>
      <span aria-hidden>
        {"\u200b"}
        {value.split("").map((ch, i) =>
          /\d/.test(ch) ? (
            <span key={i} className="inline-block h-[1lh] overflow-hidden align-top">
              <span data-tick className="flex flex-col" style={{ transform: "translateY(-50%)" }}>
                <span>{(Number(ch) + 9) % 10}</span>
                <span>{ch}</span>
              </span>
            </span>
          ) : (
            ch
          ),
        )}
      </span>
    </span>
  );
}

/**
 * The price board. Desktop: as each row reaches the middle of the screen its dotted leader
 * fills from the job to the price like a gauge needle sweeping (hot signal orange, cooling to
 * steel), and the price ticks over once, right to left, like the odometer. Scrolling back up
 * past it resets that row. Phones and reduced motion: the board at rest.
 */
export function PriceRows({ rows }: { rows: PriceRow[] }) {
  const ref = useRef<HTMLDivElement>(null);

  useDeskFx(
    ({ gsap, ScrollTrigger }) => {
      const el = ref.current;
      if (!el || prefersReducedMotion()) return;
      el.querySelectorAll<HTMLElement>("[data-row]").forEach((row) => {
        const lead = row.querySelector<HTMLElement>("[data-lead]");
        const fill = row.querySelector("[data-fill]");
        const head = row.querySelector("[data-head]");
        const reels = Array.from(row.querySelectorAll("[data-tick]")).reverse();
        if (!lead) return;
        gsap.set(fill, { scaleX: 0, transformOrigin: "0 50%" });
        gsap.set(head, { x: 0, opacity: 0 });
        gsap.set(reels, { yPercent: 0 });
        const tl = gsap
          .timeline({ paused: true })
          .set(fill, { backgroundColor: "#ff5b1f" })
          .to(head, { opacity: 1, duration: 0.08 }, 0)
          .to(fill, { scaleX: 1, duration: 0.7, ease: "power3.inOut" }, 0)
          .to(head, { x: () => lead.offsetWidth, duration: 0.7, ease: "power3.inOut" }, 0)
          .to(head, { opacity: 0, duration: 0.2 }, 0.62)
          .to(reels, { yPercent: -50, duration: 0.34, stagger: 0.05, ease: "back.out(2.2)" }, 0.55)
          .to(fill, { backgroundColor: getComputedStyle(row).color, opacity: 0.45, duration: 0.9, ease: "power1.out" }, 0.9);
        ScrollTrigger.create({
          trigger: row,
          start: "top 55%",
          onEnter: () => tl.play(),
          onLeaveBack: () => tl.reverse(),
        });
      });
    },
    { scope: ref },
  );

  return (
    <div ref={ref}>
      <Reveal stagger={0.05} as="ul" className="border-t border-fg">
        {rows.map((p) => (
          <li key={p.slug + p.job} data-row className="border-b border-line">
            <Link href={`/services/${p.slug}`} className="group flex items-baseline gap-4 py-5 max-md:gap-2 max-md:py-2">
              <span className="text-lg transition-colors group-hover:text-signal max-md:text-[0.9375rem] max-md:leading-snug">{p.job}</span>
              <span aria-hidden data-lead className="relative mb-1.5 flex-1 border-b border-dotted border-line-strong">
                <span data-fill className="absolute inset-x-0 -bottom-px h-[2px] origin-left scale-x-0" />
                <span data-head className="absolute -bottom-[3.5px] -left-[3px] size-[7px] rounded-full bg-signal opacity-0 shadow-[0_0_0_4px_rgb(255_91_31/0.2)]" />
              </span>
              <TickPrice value={p.price} />
              <ArrowUpRight className="self-center text-faint transition-colors group-hover:text-signal" />
            </Link>
          </li>
        ))}
      </Reveal>
    </div>
  );
}
