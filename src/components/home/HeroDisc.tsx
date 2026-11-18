"use client";

import clsx from "clsx";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { useDeskFx, prefersReducedMotion } from "@/lib/gsap";
import { whenLoaderDone } from "@/lib/loader";
import type { BrakeDisc, DiscGeo } from "@/components/fx/disc2d/BrakeDisc";
import { HeroCopy, HeroPicture, HeroReceipt, stillOf } from "@/components/home/Hero";
import { useBiz, useT } from "@/components/preview/BizContext";

/** Same query as the `desk` CSS variant: a big screen with a mouse. */
const DESK_MQ = "(min-width: 768px) and (hover: hover) and (pointer: fine)";
/** The 640 px+ screens that aren't `desk` (tablets, touch laptops) keep `/`'s still, as phones keep its photo. */
const TABLET_MQ = "(min-width: 640px) and (max-width: 767.98px), (min-width: 640px) and (hover: none), (min-width: 640px) and (pointer: coarse)";

/**
 * The disc's place in the hero (CSS px): centred in the room right of where the headline really
 * ends (a lead's tagline or the Serbian headline runs longer), as big as the height allows.
 */
const layoutIn =
  (host: HTMLElement) =>
  (w: number, h: number): DiscGeo => {
    let textRight = w * 0.5;
    const title = host.querySelector("#hero-title");
    if (title) {
      // the text itself, not its block-level lines (they span the whole column)
      const walk = document.createTreeWalker(title, NodeFilter.SHOW_TEXT);
      const range = document.createRange();
      let edge = 0;
      for (let n = walk.nextNode(); n; n = walk.nextNode()) {
        range.selectNodeContents(n);
        for (const rect of range.getClientRects()) edge = Math.max(edge, rect.right);
      }
      if (edge) textRight = edge - host.getBoundingClientRect().left;
    }
    const left = textRight + w * 0.02;
    const right = w * 0.985;
    const r = Math.max(h * 0.3, Math.min(h * 0.4, (right - left) / 2));
    return { cx: (left + right) / 2, cy: h * 0.505, r };
  };

/** Road-test heat, cooling: °F on the concept site, °C for Serbian previews. */
const HOT_F = 486;
const COOL_F = 142;

/** A leader line from a point on the disc (in disc radii from its centre) to a mono label up and to the left. */
function Mark({
  x,
  y,
  reach = 46,
  down,
  delay = 0,
  className,
  wrapClassName,
  children,
}: {
  x: number;
  y: number;
  reach?: number;
  down?: boolean;
  delay?: number;
  className?: string;
  wrapClassName?: string;
  children: ReactNode;
}) {
  const d = down ? `M-5 5 L-${reach} ${reach} L-${reach + 26} ${reach}` : `M-5 -5 L-${reach} -${reach} L-${reach + 26} -${reach}`;
  return (
    <div
      className={clsx("disc-mark absolute", wrapClassName)}
      style={{
        left: `calc(var(--cx) + var(--r) * ${x})`,
        top: `calc(var(--cy) + var(--r) * ${y})`,
        ["--d" as string]: `${delay}s`,
      }}
    >
      <span className="disc-mark-dot absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border border-signal bg-asphalt/40" />
      <svg aria-hidden className="absolute overflow-visible" width="1" height="1">
        <path pathLength={1} className="disc-mark-line" d={d} fill="none" stroke="currentColor" strokeWidth="1" />
      </svg>
      <div
        className={clsx(
          "disc-mark-label absolute -translate-y-1/2 whitespace-nowrap rounded-[3px] bg-asphalt/80 px-2.5 py-1.5 text-right font-mono uppercase tracking-[0.16em] backdrop-blur-sm",
          className,
        )}
        style={{ right: reach + 34, top: down ? reach : -reach }}
      >
        {children}
      </div>
    </div>
  );
}

/**
 * The homepage hero without 3D (/v2). Desktop: the same shop at night behind a cross-drilled brake
 * disc drawn in canvas 2D, face on. On arrival it spins down from a road test under the orange
 * caliper, throwing sparks, and the friction ring glows and cools through the temper colours steel
 * takes (straw, bronze, violet, blue) while a gauge counts the rotor temperature down; once it's cool
 * the pad and rotor get measured. The pointer turns it a few degrees; scrolling takes the photo, as
 * on `/`. No three.js, no WebGL. Phones and tablets get exactly what `/` gives them.
 */
export function HeroDisc({ className }: { className?: string }) {
  const biz = useBiz();
  const t = useT();
  const root = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const temp = useRef<HTMLSpanElement>(null);
  const bar = useRef<HTMLSpanElement>(null);
  const disc = useRef<BrakeDisc | null>(null);
  const progress = useRef(0);
  const [phase, setPhase] = useState<"idle" | "spin" | "measure">("idle");
  const label = biz.preview ? biz.shortName : "Torque & Temper";
  const metric = biz.lang === "sr";
  const unit = metric ? "°C" : "°F";
  const deg = (f: number) => Math.round(metric ? ((f - 32) * 5) / 9 : f);

  useEffect(() => {
    const mq = window.matchMedia(DESK_MQ);
    if (!mq.matches) return;
    let disposed = false;
    let detach = () => {};
    let unwait = () => {};
    const reduced = prefersReducedMotion();
    (async () => {
      const [{ createBrakeDisc }] = await Promise.all([
        import("@/components/fx/disc2d/BrakeDisc"),
        // the caliper is lettered in Archivo: wait for it, but never long
        Promise.race([document.fonts?.load("800 64px Archivo", label.toUpperCase()).catch(() => null), new Promise((r) => window.setTimeout(r, 400))]),
      ]);
      const cv = canvas.current;
      const host = root.current;
      if (disposed || !cv || !host) return;
      let measured = false;
      performance.mark("2d:hero:start");
      const s = createBrakeDisc(cv, {
        label,
        font: "Archivo, sans-serif",
        layout: layoutIn(host),
        onTick: (heat, time) => {
          if (temp.current) temp.current.textContent = String(deg(COOL_F + (HOT_F - COOL_F) * heat));
          if (bar.current) bar.current.style.transform = `scaleX(${0.06 + 0.94 * heat})`;
          if (!measured && time > 3.3) {
            measured = true;
            setPhase("measure");
          }
        },
      });
      performance.mark("2d:hero:ready");
      disc.current = s;
      const place = () => {
        const g = s.geo();
        host.style.setProperty("--cx", `${g.cx}px`);
        host.style.setProperty("--cy", `${g.cy}px`);
        host.style.setProperty("--r", `${g.r}px`);
      };
      place();
      s.setProgress(progress.current);
      if (reduced) {
        s.rest();
        setPhase("measure");
      } else {
        // the disc spins down in view, once the lead's logo loader has gone
        unwait = whenLoaderDone(() => {
          setPhase("spin");
          s.intro();
        });
      }
      const onMove = (e: PointerEvent) => {
        const r = host.getBoundingClientRect();
        s.setPointer(((e.clientX - r.left) / r.width) * 2 - 1, ((e.clientY - r.top) / r.height) * 2 - 1);
      };
      const onLeave = () => s.setPointer(0, 0);
      const io = new IntersectionObserver(([en]) => s.setVisible(en.isIntersecting));
      let w = cv.clientWidth;
      let h = cv.clientHeight;
      const ro = new ResizeObserver(() => {
        if (cv.clientWidth === w && cv.clientHeight === h) return;
        w = cv.clientWidth;
        h = cv.clientHeight;
        s.resize();
        place();
      });
      if (!reduced) {
        host.addEventListener("pointermove", onMove);
        host.addEventListener("pointerleave", onLeave);
      }
      io.observe(host);
      ro.observe(cv);
      detach = () => {
        host.removeEventListener("pointermove", onMove);
        host.removeEventListener("pointerleave", onLeave);
        io.disconnect();
        ro.disconnect();
      };
    })();
    return () => {
      disposed = true;
      detach();
      unwait();
      disc.current?.dispose();
      disc.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- deg/unit follow biz.lang, which can't change on a page
  }, [label]);

  // Scrolling takes the photo: the disc pushes in on the caliper while the frame closes into a
  // viewfinder, the shutter fires and the text goes out. The same scene as `/`.
  useDeskFx(
    ({ gsap }) => {
      const el = root.current;
      if (!el || prefersReducedMotion()) return;
      const mm = gsap.matchMedia();
      mm.add("(min-width: 1024px) and (hover: hover)", () => {
        const proxy = { p: 0 };
        const tl = gsap.timeline({
          defaults: { ease: "none" },
          scrollTrigger: {
            trigger: el,
            start: "top top",
            end: "+=100%",
            scrub: 0.8,
            pin: true,
            anticipatePin: 1,
          },
        });
        tl.fromTo("[data-frame]", { clipPath: "inset(0% 0% 0% 0%)" }, { clipPath: "inset(9% 7% 17% 38%)", duration: 1 }, 0)
          .fromTo("[data-media]", { scale: 1.08 }, { scale: 1, duration: 1 }, 0)
          .fromTo(
            proxy,
            { p: 0 },
            {
              p: 1,
              duration: 1,
              onUpdate: () => {
                progress.current = proxy.p;
                disc.current?.setProgress(proxy.p);
              },
            },
            0,
          )
          .fromTo("[data-copy]", { y: 0 }, { y: -40, duration: 1 }, 0)
          .fromTo("[data-lead]", { opacity: 1 }, { opacity: 0, duration: 0.35 }, 0)
          .fromTo("[data-gauge], [data-marks]", { opacity: 1 }, { opacity: 0, duration: 0.2 }, 0)
          .fromTo("[data-brackets]", { opacity: 0, scale: 1.12 }, { opacity: 1, scale: 1, duration: 0.3 }, 0.6)
          .fromTo("[data-flash]", { opacity: 0 }, { opacity: 0.85, duration: 0.04 }, 0.86)
          .to("[data-flash]", { opacity: 0, duration: 0.12 }, 0.9)
          .fromTo("[data-receipt]", { opacity: 0, y: 30 }, { opacity: 1, y: 0, duration: 0.14 }, 0.9);
      });
      return () => mm.revert();
    },
    { scope: root },
  );

  const still = stillOf(biz.preview);
  return (
    <section
      ref={root}
      aria-labelledby="hero-title"
      data-phase={phase}
      style={
        {
          "--cx": "73.5%",
          "--cy": "50.5%",
          "--r": "min(40svh, 25.5vw)",
        } as CSSProperties
      }
      className={clsx("hero-disc theme-dark relative h-[100svh] min-h-[640px] overflow-hidden phone:flex phone:h-auto phone:min-h-[min(76svh,39rem)] phone:flex-col", className)}
    >
      <div data-frame className="hero-frame absolute inset-0 overflow-hidden">
        <div data-media className="absolute inset-0 [animation:hero-zoom_2.4s_var(--ease-out-expo)_both] phone:animate-none">
          <HeroPicture
            plain={biz.preview}
            stillMedia={TABLET_MQ}
            alt={t("A front brake on the lift at {shop}: the disc, the orange caliper and the pads", { shop: biz.preview ? biz.shortName : "Torque & Temper" })}
          />
        </div>
        <div className="hero-shade absolute inset-0 bg-gradient-to-t from-asphalt via-asphalt/20 to-asphalt/30 max-md:from-[44%] max-md:via-asphalt/55 max-md:via-[60%] max-md:to-transparent" />
        <div className="hero-shade absolute inset-0 bg-gradient-to-r from-asphalt/75 via-asphalt/10 to-transparent max-md:hidden" />

        {/* Tablets: `/`'s still, exactly as there. A big screen with a mouse matches no source and keeps the pixel. */}
        <div className="hero-stage pointer-events-none max-sm:hidden desk:hidden">
          <picture>
            <source media={TABLET_MQ} srcSet={still.srcSet} sizes={still.sizes} />
            <img src="data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==" alt="" className="hero-still absolute inset-0 size-full" />
          </picture>
        </div>

        {/* Desktop: the disc, in canvas 2D */}
        <canvas ref={canvas} aria-hidden className="disc-canvas pointer-events-none absolute inset-0 hidden size-full desk:block" />
        {/* the disc's lower edge sinks into the dark, so the rating over it reads */}
        <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 hidden h-[34%] bg-gradient-to-t from-asphalt via-asphalt/60 to-transparent desk:block" />

        {/* Gauge and measurements (desktop) */}
        <div aria-hidden className="pointer-events-none absolute inset-0 hidden text-chalk desk:block">
          <div
            data-gauge
            className="absolute"
            style={{
              left: "calc(var(--cx) - var(--r) * 1.12 - 13.5rem)",
              top: "calc(var(--cy) - var(--r) * 0.92)",
            }}
          >
            <div className="disc-gauge w-[13.5rem]">
              <p className="font-mono text-[0.66rem] uppercase tracking-[0.16em] text-chalk/70">{t("Rotor temp · after the road test")}</p>
              <p className="mt-1.5 flex items-baseline gap-1.5 font-mono text-chalk">
                <span ref={temp} className="inline-block w-[3ch] text-right text-[2rem] font-medium tabular-nums leading-none">
                  {deg(HOT_F)}
                </span>
                <span className="text-sm text-chalk/70">{unit}</span>
              </p>
              <span className="mt-3 block h-[3px] w-full overflow-hidden bg-white/10">
                <span
                  ref={bar}
                  className="block h-full w-full origin-left"
                  style={{
                    backgroundImage: "linear-gradient(90deg, var(--temper), var(--violet) 30%, var(--bronze) 60%, var(--straw) 80%, var(--signal))",
                  }}
                />
              </span>
              <p className="disc-cool mt-2.5 font-mono text-[0.66rem] uppercase tracking-[0.16em] text-signal">{t("Cool enough to measure")}</p>
            </div>
          </div>
          <div data-marks className="absolute inset-0">
            <Mark x={0.52} y={-0.43} reach={52} className="text-[0.8rem] leading-relaxed">
              <span className="block text-chalk">{t("Front pads")}</span>
              <span className="block text-signal">{t("2 mm left · replace at 3 mm")}</span>
            </Mark>
            <Mark x={-0.27} y={0.86} down reach={30} delay={0.45} className="text-[0.8rem] leading-relaxed" wrapClassName="max-[1199px]:hidden">
              <span className="block text-chalk">{t("Rotor")}</span>
              <span className="block text-chalk/70">{t("27.4 mm · min 26 mm · reuse")}</span>
            </Mark>
          </div>
        </div>

        {/* Viewfinder brackets (desktop scroll scene), as on `/` */}
        <div data-brackets aria-hidden className="pointer-events-none absolute inset-[9%_7%_17%_38%] opacity-0 phone:hidden">
          {["left-0 top-0 border-l-2 border-t-2", "right-0 top-0 border-r-2 border-t-2", "bottom-0 left-0 border-b-2 border-l-2", "bottom-0 right-0 border-b-2 border-r-2"].map(
            (c) => (
              <span key={c} className={`absolute size-10 border-signal ${c}`} />
            ),
          )}
          <span className="absolute left-4 top-3 flex items-center gap-2 font-mono text-[0.68rem] uppercase tracking-[0.16em] text-chalk">
            <span className="size-2 rounded-full bg-signal" /> {t("Photo 01 / 12 · front pads")}
          </span>
        </div>
      </div>
      <div data-flash aria-hidden className="pointer-events-none absolute inset-0 bg-white opacity-0" />

      <HeroCopy />
      <HeroReceipt />

      <div aria-hidden className="absolute bottom-6 left-1/2 hidden -translate-x-1/2 flex-col items-center gap-2 desk:flex">
        <span className="scroll-hint h-10 w-px bg-chalk/50" />
      </div>
    </section>
  );
}
