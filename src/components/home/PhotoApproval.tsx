"use client";

import Image from "next/image";
import { useRef, useState } from "react";
import clsx from "clsx";
import { useDeskFx, prefersReducedMotion } from "@/lib/gsap";
import { Eyebrow } from "@/components/ui/Bits";
import { Camera, Check, Shield } from "@/components/ui/Icons";
import { useBiz, useT } from "@/components/preview/BizContext";
import { initialsOf } from "@/lib/biz";

const steps = [
  { icon: Camera, title: "Measured and photographed", text: "Pad thickness, tread depth, leak location. You see what the tech sees." },
  { icon: Check, title: "Approved by you", text: "A clear price for each item. Nothing happens until you tap approve." },
  { icon: Shield, title: "Invoice = quote", text: "The number you approved is the number you pay. Backed by 24 months / 24,000 miles." },
];

/** Which step each message belongs to: the photos, the approval, the matching invoice. */
const msgStep = [0, 0, 0, 1, 1, 2];

/**
 * "Photos before any work": the promise told as a text thread that plays out as you scroll.
 * Desktop pins the whole section: messages scrub in on the phone while the matching step
 * lights up and fills on the left. Phones reveal the messages on enter.
 */
export function PhotoApproval({ className }: { className?: string }) {
  const biz = useBiz();
  const t = useT();
  const root = useRef<HTMLElement>(null);
  // null = static layout (phones, reduced motion): every step shown in full.
  const [active, setActive] = useState<number | null>(null);

  useDeskFx(
    ({ gsap, ScrollTrigger }) => {
      const el = root.current;
      if (!el || prefersReducedMotion()) return;
      const msgs = gsap.utils.toArray<HTMLElement>("[data-msg]", el);
      const fills = gsap.utils.toArray<HTMLElement>("[data-fill]", el);
      const thread = el.querySelector<HTMLElement>("[data-thread]");
      const mm = gsap.matchMedia();
      mm.add("(min-width: 1024px)", () => {
        setActive(0);
        gsap.set(msgs, { opacity: 0, y: 24, scale: 0.96 });
        gsap.set(fills, { scaleY: 0 });
        // Messages 0–2 are step 1, 3–4 step 2, the last one step 3 (each message starts 0.8 apart).
        const syncStep = (at = 0) => setActive(at < 2.4 ? 0 : at < 4 ? 1 : 2);
        const tl = gsap.timeline({
          scrollTrigger: {
            trigger: "[data-pin]",
            start: "top top",
            end: "+=1600",
            scrub: 0.6,
            pin: true,
            invalidateOnRefresh: true,
            onRefresh: (self) => syncStep(self.animation?.time()),
          },
          onUpdate: () => syncStep(tl.time()),
        });
        msgs.forEach((m, i) => {
          const at = i * 0.8;
          tl.to(m, { opacity: 1, y: 0, scale: 1, duration: 0.6, ease: "back.out(1.6)" }, at);
          // Short screens: slide the thread up so the newest message stays in view, like a real chat.
          if (thread)
            tl.to(thread, { y: () => -Math.max(0, m.offsetTop + m.offsetHeight + 16 - (thread.parentElement?.clientHeight ?? 0)), duration: 0.6, ease: "power2.out" }, at);
          // The step's rail fills message by message.
          const step = msgStep[i];
          const of = msgStep.filter((s) => s === step).length;
          const nth = msgStep.slice(0, i + 1).filter((s) => s === step).length;
          tl.to(fills[step], { scaleY: nth / of, duration: 0.6, ease: "none" }, at);
        });
        tl.fromTo("[data-stamp]", { opacity: 0, scale: 1.6, rotate: -18 }, { opacity: 1, scale: 1, rotate: -8, duration: 0.3, ease: "back.out(2)" }, "-=0.4");
        // Let the finished thread sit for a beat before the section scrolls away.
        tl.to({}, { duration: 0.8 });
        return () => setActive(null);
      });
      mm.add("(max-width: 1023px)", () => {
        gsap.set(msgs, { opacity: 0, y: 20 });
        ScrollTrigger.batch(msgs, { start: "top 90%", onEnter: (b) => gsap.to(b, { opacity: 1, y: 0, stagger: 0.18, duration: 0.8 }) });
      });
      return () => mm.revert();
    },
    { scope: root },
  );

  return (
    <section ref={root} aria-labelledby="photos-title" className={clsx("theme-chalk relative overflow-hidden py-24 lg:py-0 phone:py-7", className)}>
      <div
        data-pin
        className="wrap grid gap-16 max-md:gap-6 lg:min-h-svh lg:grid-cols-[1.1fr_0.9fr] lg:items-center lg:gap-24 lg:pb-4 lg:pt-[calc(var(--header-h)+1rem)]"
      >
        <div className="flex flex-col">
          <Eyebrow>{t("How we work")}</Eyebrow>
          <h2 id="photos-title" className="t-h1 mt-6 max-w-[12ch] max-md:mt-3 max-md:max-w-none max-md:text-[1.95rem] lg:text-[min(5.6vw,9svh)]">
            {t("Photos before")} <span className="text-signal">{t("any")}</span> {t("work.")}
          </h2>
          <p className="t-lead mt-8 max-w-xl text-muted max-md:mt-3 lg:mt-6">
            {t("Most people dread the call from the mechanic because they can't see what's wrong. So we show you. Every recommendation arrives by text with photos, measurements and a price, and nothing gets done until you tap approve.")}
          </p>
          <ol className="mt-12 grid gap-px bg-line max-md:mt-4 sm:grid-cols-3 lg:mt-8 lg:max-w-xl lg:grid-cols-1 lg:gap-0 lg:bg-transparent">
            {steps.map((s, i) => {
              const on = active === null || active === i;
              return (
                <li
                  key={s.title}
                  aria-current={active === i ? "step" : undefined}
                  className={clsx(
                    "relative flex flex-col gap-3 bg-chalk p-6 transition-opacity duration-500 max-md:gap-1 max-md:px-0 max-md:py-2 lg:gap-0 lg:bg-transparent lg:py-3.5 lg:pl-8 lg:pr-0",
                    !on && "lg:opacity-40",
                  )}
                >
                  {/* Progress rail: fills as this step's messages arrive (desktop) */}
                  <span aria-hidden className="absolute inset-y-0 left-0 hidden w-[2px] bg-line lg:block">
                    <span data-fill className="block h-full w-full origin-top bg-signal" />
                  </span>
                  <div className="flex flex-col gap-3 max-md:flex-row max-md:items-center lg:flex-row lg:items-center lg:gap-4">
                    <span className="flex items-center justify-between max-md:contents lg:contents">
                      <s.icon className="text-signal" width={22} height={22} />
                      <span className="font-mono text-xs text-faint max-md:order-first lg:order-first">0{i + 1}</span>
                    </span>
                    <h3 className="t-h3 text-[1.25rem] max-md:text-[1.1rem]">{t(s.title)}</h3>
                  </div>
                  <div className={clsx("grid transition-[grid-template-rows] duration-500 ease-[var(--ease-out-expo)]", on ? "grid-rows-[1fr]" : "grid-rows-[0fr]")}>
                    <p className="overflow-hidden text-sm leading-relaxed text-muted lg:pl-[4.25rem] lg:pt-2">{t(s.text)}</p>
                  </div>
                </li>
              );
            })}
          </ol>
        </div>

        {/* Phone */}
        <div className="flex justify-center">
          <div className="relative w-full max-w-[360px] rounded-[2.6rem] bg-asphalt p-2.5 shadow-[0_40px_90px_-30px_rgba(14,15,17,0.55)]">
            <div className="flex flex-col overflow-hidden rounded-[2.1rem] bg-[#141518] text-chalk [--signal-text:var(--signal)] lg:h-[min(680px,calc(100svh-var(--header-h)-3.25rem))] phone:!h-auto">
              <div className="flex items-center gap-3 border-b border-white/10 px-5 pb-3 pt-5 max-md:px-4 max-md:pb-2.5 max-md:pt-3.5">
                <span className="grid size-9 place-items-center rounded-full bg-signal font-display text-sm font-extrabold text-asphalt [--wdth:110]">{biz.preview ? initialsOf(biz.shortName) : "T&T"}</span>
                <span className="flex flex-col leading-tight">
                  <span className="text-sm font-medium">{biz.preview ? biz.shortName : "Torque & Temper"}</span>
                  <span className="text-[0.7rem] text-chalk/70">{biz.preview ? t("Service advisor") : "Dana · Service advisor"}</span>
                </span>
                <span className="ml-auto font-mono text-[0.62rem] uppercase tracking-[0.14em] text-chalk/70">{t("9:42 am")}</span>
              </div>
              <div className="min-h-0 flex-1 overflow-hidden px-3.5 py-4 text-[0.84rem] leading-snug max-md:py-3">
                <div data-thread className="relative flex flex-col gap-2.5 max-md:gap-2">
                  <div data-msg className="shrink-0 max-w-[85%] self-start rounded-2xl rounded-bl-md bg-graphite-2 px-3.5 py-2.5">
                    {biz.preview
                      ? t("Hi Marisol, it's {name}. Your CR-V is on the lift. Here's what we found:", { name: biz.shortName })
                      : "Hi Marisol, it's Dana at Torque & Temper. Diego has your CR-V on the lift. Here's what he found:"}
                  </div>
                  <figure data-msg className="shrink-0 relative w-[78%] self-start overflow-hidden rounded-2xl rounded-bl-md">
                    <Image src="/images/brake-rotor-red.jpg" alt={t("Photo sent to the customer: a worn front brake pad and rotor")} width={400} height={300} sizes="280px" className="h-36 w-full object-cover max-md:h-24" quality={60} />
                    <figcaption className="absolute bottom-2 left-2 rounded bg-asphalt/85 px-2 py-1 font-mono text-[0.6rem] uppercase tracking-[0.12em]">
                      {t("Front pad")} · <span className="text-signal">{t("2.1 mm")}</span> / {t("new 10 mm")}
                    </figcaption>
                  </figure>
                  <div data-msg className="shrink-0 max-w-[85%] self-start rounded-2xl rounded-bl-md bg-graphite-2 px-3.5 py-2.5">
                    {t("Front pads are at 2 mm. Rotors are still in spec, so no need to replace them.")}
                  </div>
                  <div data-msg className="shrink-0 w-[85%] self-start rounded-2xl rounded-bl-md border border-white/10 bg-asphalt p-3">
                    <p className="font-mono text-[0.6rem] uppercase tracking-[0.14em] text-chalk/70">{t("Estimate #20417")}</p>
                    <p className="mt-1.5 flex justify-between">
                      <span>{t("Front pads + hardware")}</span>
                      <span className="font-mono">{t("$189.00")}</span>
                    </p>
                    <p className="mt-0.5 text-[0.72rem] text-chalk/70">{t("Ready by 12:30 pm · 24/24 warranty")}</p>
                    <div className="mt-3 grid grid-cols-2 gap-2 text-center font-mono text-[0.62rem] uppercase tracking-[0.12em]">
                      <span className="rounded-lg bg-signal py-2 text-asphalt">{t("Approve")}</span>
                      <span className="rounded-lg border border-white/15 py-2">{t("Call me")}</span>
                    </div>
                  </div>
                  <div data-msg className="shrink-0 max-w-[75%] self-end rounded-2xl rounded-br-md bg-[#2f5d9b] px-3.5 py-2.5">
                    {t("Approved. Thank you for the photo!")}
                  </div>
                  <div data-msg className="shrink-0 relative max-w-[85%] self-start rounded-2xl rounded-bl-md bg-graphite-2 px-3.5 py-2.5">
                    {t("Done ✓ Test-drove 4 miles, quiet and smooth. Invoice $189.00, same as the quote.")}
                    <span
                      data-stamp
                      className="absolute -right-3 -top-4 rotate-[-8deg] border-2 border-signal px-2 py-0.5 font-mono text-[0.6rem] font-medium uppercase tracking-[0.16em] text-signal max-md:static max-md:mt-2 max-md:block max-md:w-fit"
                    >
                      {t("Invoice = quote")}
                    </span>
                  </div>
                </div>
              </div>
              <div className="mx-3.5 mb-4 flex items-center gap-2 rounded-full border border-white/10 px-4 py-2.5 text-[0.78rem] text-chalk/60 max-md:hidden">
                {t("Text message")}
                <span className="ml-auto size-6 rounded-full bg-signal/90" aria-hidden />
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
