"use client";

import { getImageProps } from "next/image";
import { preload } from "react-dom";
import clsx from "clsx";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useDeskFx, prefersReducedMotion, isPhone } from "@/lib/gsap";
import { after3DGate, markNo3D, stillMode, warmInTurn } from "@/lib/three-gate";
import { whenLoaderDone } from "@/lib/loader";
import type { AnchorId, BrakeCorner } from "@/components/fx/brake3d/BrakeScene";
import { BookButton, CallButton, Stars } from "@/components/ui/Bits";
import { OpenBadge } from "@/components/ui/OpenBadge";
import { Google } from "@/components/ui/Icons";
import { site } from "@/lib/site";
import { useBiz, useT } from "@/components/preview/BizContext";
import { num } from "@/lib/t";

const DESKTOP_MQ = "(min-width: 640px)";

/**
 * The rendered still of the 3D brake corner (transparent), at the 16:9 frame the scene crops like `cover`.
 * The concept site's caliper carries its name; previews get a plain one (the live 3D paints theirs).
 */
export const stillOf = (plain: boolean) => {
  const f = (w: number) => `/images/hero-brake${plain ? "-plain" : ""}-${w}.webp`;
  return { src: f(1920), srcSet: `${f(1280)} 1280w, ${f(1920)} 1920w, ${f(2560)} 2560w`, sizes: "max(100vw, 177.78vh)" };
};

/**
 * Wider screens: the shop at night, softened like a lens focused on the part in front of it, with
 * the brake still over it. Phones: one image, a still rendered from the same scene with the shop
 * behind it, above the headline. Both preloaded by media query.
 */
export function HeroPicture({ alt, plain, stillMedia = DESKTOP_MQ }: { alt: string; plain: boolean; stillMedia?: string }) {
  const still = stillOf(plain);
  const { props: desk } = getImageProps({ alt: "", sizes: "100vw", width: 1920, height: 1080, quality: 75, src: "/images/hero-backdrop-lift.jpg" });
  // 75vw: phones get a sharp 2x-ish file rather than a slower 3x one
  const { props: mob } = getImageProps({ alt, sizes: "75vw", width: 1125, height: 1032, quality: 75, src: plain ? "/images/hero-phone-brake-plain.jpg" : "/images/hero-phone-brake.jpg" });
  preload(desk.src, { as: "image", imageSrcSet: desk.srcSet, imageSizes: "100vw", media: DESKTOP_MQ, fetchPriority: "high" });
  preload(still.src, { as: "image", imageSrcSet: still.srcSet, imageSizes: still.sizes, media: stillMedia, fetchPriority: "high" });
  preload(mob.src, { as: "image", imageSrcSet: mob.srcSet, imageSizes: "75vw", media: "(max-width: 639px)", fetchPriority: "high" });
  const { srcSet: mobSrcSet, ...rest } = mob;
  return (
    <picture>
      <source media={DESKTOP_MQ} srcSet={desk.srcSet} sizes="100vw" />
      {/* eslint-disable-next-line jsx-a11y/alt-text -- alt comes from getImageProps */}
      <img {...rest} srcSet={mobSrcSet} loading="eager" fetchPriority="high" className="absolute inset-0 size-full object-cover max-sm:h-[21.5rem]" />
    </picture>
  );
}

/** Where each labelled point sits in the 16:9 frame at rest (from the scene; the live canvas moves them). */
const AT_REST: Record<AnchorId, [number, number]> = { caliper: [79.94, 20.77], stud: [63.52, 37.44], pad: [70, 40], rotor: [64.86, 62.45] };

/** A leader line from a point on the part to a mono label, up or down and to the left. */
function Callout({ id, down, reach = 38, delay, className, children }: { id: AnchorId; down?: boolean; reach?: number; delay?: number; className?: string; children: ReactNode }) {
  const [x, y] = AT_REST[id];
  const d = down ? `M-5 5 L-${reach} ${reach} L-${reach + 24} ${reach}` : `M-5 -5 L-${reach} -${reach} L-${reach + 24} -${reach}`;
  return (
    <div data-anchor={id} className="absolute" style={{ left: `${x}%`, top: `${y}%` }}>
      <span className={clsx("absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border border-signal bg-asphalt/30", delay !== undefined && "anim-fade")} style={{ ["--d" as string]: `${delay ?? 0}s` }} />
      <svg aria-hidden className="absolute overflow-visible" width="1" height="1">
        <path pathLength={1} className={clsx(delay !== undefined && "anim-draw")} style={{ ["--d" as string]: `${(delay ?? 0) + 0.1}s` }} d={d} fill="none" stroke="currentColor" strokeWidth="1" />
      </svg>
      <div
        className={clsx("absolute -translate-y-1/2 whitespace-nowrap rounded-[3px] bg-asphalt/75 px-2 py-1 text-right font-mono uppercase tracking-[0.16em] backdrop-blur-sm", delay !== undefined && "anim-fade", className)}
        style={{ ["--d" as string]: `${(delay ?? 0) + 0.5}s`, right: reach + 32, top: down ? reach : -reach }}
      >
        {children}
      </div>
    </div>
  );
}

/**
 * Lift-bay hero. A front brake corner with the wheel off, in 3D on desktop: on arrival the disc
 * spins down under the caliper with sparks and a glow that cools through the heat-tint colours;
 * the pointer turns it a few degrees. Scrolling "takes the photo": the corner comes apart, the
 * camera pushes in on the worn outer pad, the frame shrinks to a viewfinder, the shutter fires and
 * the "photo sent" text appears. That's the shop's whole promise.
 *
 * The still rendered from that scene is in the server HTML (and is all a phone, a tablet, reduced
 * motion, Save-Data or a computer without a real GPU ever gets: zero bytes of three.js). After load
 * the scene is built and its shaders compiled behind the still, and only then does the canvas fade
 * in. If its first 2 s run slow, it fades back to the still for the rest of the visit. Phones: headline, rating and a Call button with the number all in the
 * first screen, painted at once, with the next section peeking in below.
 */
export function Hero({ className }: { className?: string }) {
  const biz = useBiz();
  const t = useT();
  const root = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const scene = useRef<BrakeCorner | null>(null);
  const progress = useRef(0);
  const [live, setLive] = useState(false);
  const label = biz.preview ? biz.shortName : "Torque & Temper";

  // The 3D corner: only after load, only past the gate, three.js fetched inside the callback, and
  // first in the warm-up queue.
  useEffect(() => {
    if (isPhone()) return;
    let disposed = false;
    let detach = () => {};
    let unqueue = () => {};
    let unwait = () => {};
    const cancel = after3DGate(() => {
      unqueue = warmInTurn(0, async () => {
        const still = stillMode();
        performance.mark("3d:hero:start");
        const [{ createBrakeCorner }, { frameWatch }] = await Promise.all([
          import("@/components/fx/brake3d/BrakeScene"),
          import("@/lib/frame-watch"),
          // the name decides the subset (latin-ext for č ć š ž đ)
          document.fonts?.load("800 64px Archivo", label.toUpperCase()).catch(() => null),
        ]);
        const cv = canvas.current;
        const host = root.current;
        const st = stage.current;
        if (disposed || !cv || !host || !st) return;
        const anchors = st.querySelectorAll<HTMLElement>("[data-anchor]");
        let s: BrakeCorner;
        let on = false;
        // Callouts follow their points: canvas pixels → % of the 16:9 stage.
        const follow = () => {
          const a = s.anchors();
          const { offsetLeft: l, offsetTop: tp, offsetWidth: w, offsetHeight: h } = st;
          anchors.forEach((el) => {
            const p = a[el.dataset.anchor as AnchorId];
            el.style.left = `${((p.x - l) / w) * 100}%`;
            el.style.top = `${((p.y - tp) / h) * 100}%`;
          });
        };
        // Slow first seconds: back to the still (and the callouts to its points), for the whole visit.
        const watch = frameWatch("hero", () => {
          markNo3D("slow");
          performance.mark("3d:hero:fallback");
          on = false;
          setLive(false);
          s.setVisible(false);
          detach();
          detach = () => {};
          anchors.forEach((el) => {
            const [x, y] = AT_REST[el.dataset.anchor as AnchorId];
            el.style.left = `${x}%`;
            el.style.top = `${y}%`;
          });
          window.setTimeout(() => {
            if (disposed) return; // unmounted meanwhile: the cleanup freed it
            if (scene.current === s) scene.current = null;
            s.dispose();
          }, 800);
        });
        try {
          // the stills script renders the plain caliper with ?plain, on a software GPU
          s = await createBrakeCorner(cv, {
            strict: !still,
            label: still && new URLSearchParams(location.search).has("plain") ? "" : label,
            font: "Archivo, sans-serif",
            onFrame: (ts, chained, since) => {
              if (!on) return;
              follow();
              watch.tick(ts, chained, performance.now() - since);
            },
          });
        } catch {
          if (!still) markNo3D("gpu");
          return; // no real GPU: the still stays
        }
        if (disposed) {
          s.dispose(); // unmounted while it was being built
          return;
        }
        scene.current = s;
        if (still) {
          s.still(still === "phone" ? "phone" : "desktop");
          return;
        }
        s.setProgress(progress.current);
        await s.warm();
        if (disposed) return;
        performance.mark("3d:hero:ready");
        on = true;
        follow();
        setLive(true);
        // the disc spins down in view, once the lead's logo loader has gone
        unwait = whenLoaderDone(() => s.intro());
        const onMove = (e: PointerEvent) => {
          const r = host.getBoundingClientRect();
          s.setPointer(((e.clientX - r.left) / r.width) * 2 - 1, ((e.clientY - r.top) / r.height) * 2 - 1);
        };
        const onLeave = () => s.setPointer(0, 0);
        const io = new IntersectionObserver(([en]) => s.setVisible(en.isIntersecting));
        const ro = new ResizeObserver(() => s.resize());
        host.addEventListener("pointermove", onMove);
        host.addEventListener("pointerleave", onLeave);
        io.observe(host);
        ro.observe(cv);
        detach = () => {
          host.removeEventListener("pointermove", onMove);
          host.removeEventListener("pointerleave", onLeave);
          io.disconnect();
          ro.disconnect();
        };
        // the next scene warms up once this one has shown it can keep up (or after 4 s at most)
        await Promise.race([watch.done, new Promise((r) => window.setTimeout(r, 4000))]);
      });
    });
    return () => {
      disposed = true;
      cancel();
      unqueue();
      unwait();
      detach();
      scene.current?.dispose();
      scene.current = null;
    };
  }, [label]);

  useDeskFx(
    ({ gsap }) => {
      const el = root.current;
      if (!el || prefersReducedMotion()) return;
      const mm = gsap.matchMedia();
      mm.add("(min-width: 1024px) and (hover: hover)", () => {
        const proxy = { p: 0 };
        const tl = gsap.timeline({
          defaults: { ease: "none" },
          scrollTrigger: { trigger: el, start: "top top", end: "+=110%", scrub: 0.8, pin: true, anticipatePin: 1 },
        });
        tl.fromTo("[data-frame], .hero-canvas", { clipPath: "inset(0% 0% 0% 0%)" }, { clipPath: "inset(9% 7% 17% 38%)", duration: 1 }, 0)
          .fromTo("[data-media]", { scale: 1.08 }, { scale: 1, duration: 1 }, 0)
          .fromTo(
            proxy,
            { p: 0 },
            {
              p: 1,
              duration: 1,
              onUpdate: () => {
                progress.current = proxy.p;
                scene.current?.setProgress(proxy.p);
              },
            },
            0,
          )
          .fromTo("[data-copy]", { y: 0 }, { y: -40, duration: 1 }, 0)
          .fromTo("[data-lead]", { opacity: 1 }, { opacity: 0, duration: 0.35 }, 0)
          .fromTo("[data-callouts]", { opacity: 1 }, { opacity: 0, duration: 0.2 }, 0)
          .fromTo("[data-xlabels]", { opacity: 0 }, { opacity: 1, duration: 0.14 }, 0.46)
          .fromTo("[data-brackets]", { opacity: 0, scale: 1.12 }, { opacity: 1, scale: 1, duration: 0.3 }, 0.62)
          .fromTo("[data-flash]", { opacity: 0 }, { opacity: 0.85, duration: 0.04 }, 0.86)
          .to("[data-flash]", { opacity: 0, duration: 0.12 }, 0.9)
          .fromTo("[data-receipt]", { opacity: 0, y: 30 }, { opacity: 1, y: 0, duration: 0.14 }, 0.9);
      });
      return () => mm.revert();
    },
    { scope: root },
  );

  return (
    <section
      ref={root}
      aria-labelledby="hero-title"
      className={clsx("theme-dark relative h-[100svh] min-h-[640px] overflow-hidden phone:flex phone:h-auto phone:min-h-[min(76svh,39rem)] phone:flex-col", className)}
    >
      {/* Media frame */}
      <div data-frame className="hero-frame absolute inset-0 overflow-hidden">
        <div data-media className="absolute inset-0 [animation:hero-zoom_2.4s_var(--ease-out-expo)_both] phone:animate-none">
          <HeroPicture plain={biz.preview} alt={t("A front brake on the lift at {shop}: the disc, the orange caliper and the pads", { shop: biz.preview ? biz.shortName : "Torque & Temper" })} />
        </div>
        <div className="hero-shade absolute inset-0 bg-gradient-to-t from-asphalt via-asphalt/12 to-asphalt/20 max-md:from-[44%] max-md:via-asphalt/55 max-md:via-[60%] max-md:to-transparent" />
        <div className="hero-shade absolute inset-0 bg-gradient-to-r from-asphalt/75 via-asphalt/5 to-transparent max-md:hidden" />

        {/* The 16:9 stage: the still, then the live canvas over it, and the labels on the parts */}
        <div className="hero-stage pointer-events-none max-sm:hidden">
          {/* A pre-sized transparent still (next/image would only re-encode it). Phones match no source
              and keep the inline pixel: their brake is already in their own photo. */}
          <picture>
            <source media={DESKTOP_MQ} srcSet={stillOf(biz.preview).srcSet} sizes={stillOf(biz.preview).sizes} />
            <img
              src="data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw=="
              alt=""
              fetchPriority="high"
              className={clsx("hero-still absolute inset-0 size-full transition-opacity duration-700", live && "opacity-0")}
            />
          </picture>
        </div>
        <canvas
          ref={canvas}
          aria-hidden
          className={clsx("hero-canvas pointer-events-none absolute inset-0 hidden size-full transition-opacity duration-700 lg:block", live ? "opacity-100" : "opacity-0")}
        />
        {/* The labels on the parts, over the canvas, on the same stage */}
        <div ref={stage} className="hero-stage pointer-events-none max-sm:hidden">
          <div data-callouts aria-hidden className="absolute inset-0 hidden text-chalk md:block">
            <Callout id="caliper" reach={58} delay={0.9} className="text-[0.7rem] text-chalk">
              {t("Bay 03 · lift up · 7:42 am")}
            </Callout>
            <Callout id="stud" delay={1.3} className="text-[0.7rem] text-chalk/85">
              {t("Lug M12 · 110 N·m")}
            </Callout>
          </div>
          {/* Measurements once it's apart (live 3D only) */}
          <div data-xlabels aria-hidden className={clsx("absolute inset-0 text-chalk opacity-0", !live && "invisible")}>
            <Callout id="pad" className="text-[0.8rem] leading-relaxed">
              <span className="block text-chalk">{t("Front pads")}</span>
              <span className="block text-signal">{t("2 mm left · replace at 3 mm")}</span>
            </Callout>
            <Callout id="rotor" down className="text-[0.8rem] leading-relaxed">
              <span className="block text-chalk">{t("Rotor")}</span>
              <span className="block text-chalk/70">{t("27.4 mm · min 26 mm · reuse")}</span>
            </Callout>
          </div>
        </div>

        {/* Viewfinder brackets + shutter flash (desktop scroll scene) */}
        <div data-brackets aria-hidden className="pointer-events-none absolute inset-[9%_7%_17%_38%] opacity-0 phone:hidden">
          {["left-0 top-0 border-l-2 border-t-2", "right-0 top-0 border-r-2 border-t-2", "bottom-0 left-0 border-b-2 border-l-2", "bottom-0 right-0 border-b-2 border-r-2"].map((c) => (
            <span key={c} className={`absolute size-10 border-signal ${c}`} />
          ))}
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

/** The hero's words, rating and buttons, shared by both homepages (`/` and /v2): painted at once, never faded in. */
export function HeroCopy() {
  const biz = useBiz();
  const t = useT();
  // Phones always say the service and the town: a tagline or a Serbian headline may not.
  const townLine = biz.tagline
    ? biz.tagline.toLowerCase().includes(biz.area.toLowerCase())
      ? null
      : t("Auto repair · {area}", { area: biz.area })
    : t("in {area}", { area: biz.area }).includes(biz.area)
      ? null
      : biz.area;
  const town = townLine && <span className="mt-2.5 hidden text-[0.48em] leading-none tracking-normal text-signal phone:block">{townLine}</span>;

  return (
    <div data-copy className="hero-copy wrap relative flex h-full flex-col justify-end pb-24 pt-[calc(var(--header-h)+2rem)] md:pb-14 phone:h-auto phone:flex-1 phone:pb-5 phone:pt-[calc(var(--header-h)+3.25rem)]">
      <p className="t-eyebrow mb-6 flex items-center gap-3 text-chalk/80 max-md:mb-3 max-md:gap-2 max-md:text-[0.625rem] max-md:tracking-[0.1em]">
        <span className="stripe" aria-hidden />
        {biz.preview ? (
          <span className="min-w-0 truncate">{[biz.name, [biz.address.city, biz.address.region].filter(Boolean).join(", ")].filter(Boolean).join(" · ")}</span>
        ) : (
          <>Family-owned · ASE certified · Since {site.founded}</>
        )}
      </p>
      {biz.tagline ? (
        <h1 id="hero-title" className="t-display max-w-[16ch] text-chalk !text-[clamp(2.8rem,6.4vw,8rem)] [overflow-wrap:anywhere] max-md:!text-[2.6rem]">
          {biz.tagline}
          <span className="text-signal">.</span>
          {town}
        </h1>
      ) : (
        <h1 id="hero-title" className="t-display text-chalk !text-[clamp(3.1rem,7.4vw,9rem)] [overflow-wrap:anywhere] max-md:!text-[min(2.85rem,12.1vw)]">
          <span className="block">{t("Honest")}</span>
          <span className="block">{t("auto repair")}</span>
          <span className="block">
            {t("in {area}", { area: biz.area })}
            <span className="text-signal">.</span>
          </span>
          {town}
        </h1>
      )}

      <div data-lead className="mt-8 grid gap-6 md:mt-10 md:grid-cols-[minmax(0,34rem)_auto] md:items-end md:justify-between max-md:mt-3 max-md:gap-3">
        <div className="max-md:order-2">
          <p className="t-lead max-w-xl text-chalk/85 max-md:text-[0.9375rem] max-md:leading-snug">
            {t("We text you photos of the problem before we touch a wrench. You approve every dollar, and the invoice matches the quote.")}
          </p>
          <div className="mt-7 flex flex-wrap items-center gap-3 max-md:mt-3 max-md:grid max-md:grid-cols-[minmax(0,1fr)_auto] max-md:gap-2">
            <BookButton
              wrapClassName={clsx("inline-block", biz.phone ? "max-md:order-2" : "max-md:col-span-2")}
              className={clsx("max-md:w-full max-md:!px-4", biz.phone && "max-md:!bg-white/10 max-md:!text-chalk")}
            >
              <span className="max-md:hidden">{t("Book a repair")}</span>
              <span className="md:hidden">{t("Book")}</span>
            </BookButton>
            {/* On phones Call leads and shows the number; the bottom bar takes over once this scrolls away */}
            <CallButton
              id="hero-call"
              wrapClassName="inline-block max-md:order-1 max-md:block"
              className="hidden sm:inline-flex max-md:!flex max-md:w-full max-md:!bg-signal max-md:!px-3 max-md:!text-asphalt max-md:!shadow-none max-md:tracking-[0.06em]"
            />
          </div>
        </div>
        <div className="flex flex-col gap-3 md:items-end max-md:order-1 max-md:flex-row max-md:flex-wrap max-md:items-center max-md:gap-x-3 max-md:gap-y-1.5">
          {biz.rating && (
            <>
              <div className="flex items-center gap-3 max-md:gap-2">
                <Google />
                <span className="font-display text-3xl font-extrabold [--wdth:90] max-md:text-2xl">{num(biz, biz.rating.value)}</span>
                <Stars value={biz.rating.value} />
              </div>
              <p className="font-mono text-[0.72rem] uppercase tracking-[0.14em] text-chalk/70 max-md:text-[0.66rem] max-md:tracking-[0.08em]">{t("{count} Google reviews", { count: biz.rating.count })}</p>
            </>
          )}
          <OpenBadge className="text-chalk/80 max-md:w-full max-md:min-w-0 max-md:text-[0.66rem] max-md:tracking-[0.08em]" />
        </div>
      </div>
    </div>
  );
}

/** "Photo sent" receipt at the end of the desktop scroll scene. */
export function HeroReceipt() {
  const biz = useBiz();
  const t = useT();
  return (
    <div
      data-receipt
      aria-hidden
      className="pointer-events-none absolute bottom-[8%] right-[7%] hidden w-[20rem] rounded-2xl border border-white/10 bg-asphalt/90 p-4 opacity-0 backdrop-blur-xl lg:block"
    >
      <p className="font-mono text-[0.66rem] uppercase tracking-[0.16em] text-chalk/60">{t("Text message · now")}</p>
      <p className="mt-2 text-sm leading-snug text-chalk">
        {biz.preview ? t("Hi Marisol, it's {name}. Photo attached: front pads at 2 mm.", { name: biz.shortName }) : "Hi Marisol, Dana at Torque & Temper. Photo attached: front pads at 2 mm."}{" "}
        <span className="text-signal">{t("$189, approve?")}</span>
      </p>
    </div>
  );
}
