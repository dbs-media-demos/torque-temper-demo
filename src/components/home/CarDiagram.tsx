"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import clsx from "clsx";
import { useDeskFx, isPhone } from "@/lib/gsap";
import { after3DGate, markNo3D, stillMode, warmInTurn } from "@/lib/three-gate";
import type { XrayCar } from "@/components/fx/car3d/XrayCar";
import { systems as allSystems } from "@/content/systems";
import { useT } from "@/components/preview/BizContext";
import { localSystems } from "@/i18n/content";
import type { SystemId } from "@/content/services";
import { ArrowRight } from "@/components/ui/Icons";

/** Stills rendered from the 3D car, one per system lit (transparent, on the section's blueprint grid). */
const still = (id: SystemId) => ({ src: `/images/car/${id}-1280.webp`, srcSet: `/images/car/${id}-720.webp 720w, /images/car/${id}-1280.webp 1280w` });

/**
 * "Inside your car". Desktop: an X-ray sedan in 3D you can drag to turn; when the section comes up
 * a scan draws it nose to tail and each system lights in turn. Hover a marker or pick a chip and
 * that system glows while the camera swings round to it; scrolling turns the car slowly.
 *
 * Phones, tablets, reduced motion and no real GPU: a still rendered from that scene for each system,
 * swapped on tap, with the same chips and the same panel (zero bytes of three.js). On desktop the
 * scene warms up behind the still while the browser is idle after the hero is ready, not when the
 * visitor gets here; if its first 2 s of motion run slow, the stills come back for the visit.
 * `flat` (the homepage without 3D, /v2): the stills for everyone, and three.js is never asked for.
 */
export function CarDiagram({ flat = false }: { flat?: boolean }) {
  const root = useRef<HTMLDivElement>(null);
  const view = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const scene = useRef<XrayCar | null>(null);
  const t = useT();
  const systems = useMemo(() => localSystems(t, allSystems), [t]);
  const [active, setActive] = useState<SystemId>("brakes");
  const picked = useRef<SystemId>("brakes");
  const [live, setLive] = useState(false);
  const current = systems.find((s) => s.id === active)!;

  useEffect(() => {
    if (flat || isPhone()) return;
    let disposed = false;
    let detach = () => {};
    let unqueue = () => {};
    const cancel = after3DGate(() => {
      unqueue = warmInTurn(1, async () => {
        const still = stillMode() === "car";
        performance.mark("3d:car:start");
        const [{ createXrayCar }, { frameWatch }] = await Promise.all([import("@/components/fx/car3d/XrayCar"), import("@/lib/frame-watch")]);
        const cv = canvas.current;
        const box = view.current;
        if (disposed || !cv || !box) return;
        const marks = box.querySelectorAll<HTMLElement>("[data-mark]");
        let s: XrayCar;
        let on = false;
        const follow = () => {
          const a = s.anchors();
          marks.forEach((el) => {
            const p = a[el.dataset.mark as SystemId];
            el.style.transform = `translate3d(${p.x}px, ${p.y}px, 0)`;
            el.style.opacity = p.behind ? "0.45" : "1";
          });
        };
        // Slow first seconds of motion: back to the stills, for the whole visit. A lighter scene than
        // the hero (≈0.7 ms of script a frame on a fast desktop), so a lower cost limit: the same ~4x margin.
        const watch = frameWatch("car", () => {
          markNo3D("slow");
          performance.mark("3d:car:fallback");
          on = false;
          setLive(false);
          s.setVisible(false);
          detach();
          detach = () => {};
          window.setTimeout(() => {
            if (disposed) return; // unmounted meanwhile: the cleanup freed it
            if (scene.current === s) scene.current = null;
            s.dispose();
          }, 800);
        }, { maxCost: 3 });
        try {
          s = await createXrayCar(cv, {
            strict: !still,
            initial: picked.current,
            onFrame: (ts, chained, since) => {
              if (!on) return;
              follow();
              watch.tick(ts, chained, performance.now() - since);
            },
          });
        } catch {
          if (!still) markNo3D("gpu");
          return; // no real GPU: the stills stay
        }
        if (disposed) {
          s.dispose(); // unmounted while it was being built
          return;
        }
        scene.current = s;
        if (still) {
          (window as Window & { __carStill?: XrayCar["still"] }).__carStill = s.still;
          cv.dataset.ready = "true";
          return;
        }
        await s.warm();
        if (disposed) return;
        performance.mark("3d:car:ready");
        on = true;
        follow();
        setLive(true);
        // the scan + roll call the first time most of it is on screen
        const io = new IntersectionObserver(
          ([en]) => {
            s.setVisible(en.isIntersecting);
            if (en.intersectionRatio > 0.45) s.reveal();
          },
          { threshold: [0, 0.45] },
        );
        const ro = new ResizeObserver(() => s.resize());
        // drag to turn
        let last: { x: number; y: number } | null = null;
        const down = (e: PointerEvent) => {
          if (e.button !== 0 || (e.target as HTMLElement).closest("[data-mark]")) return;
          last = { x: e.clientX, y: e.clientY };
          box.setPointerCapture(e.pointerId);
          box.dataset.dragging = "true";
        };
        const move = (e: PointerEvent) => {
          if (!last) return;
          s.drag(e.clientX - last.x, e.clientY - last.y);
          last = { x: e.clientX, y: e.clientY };
        };
        const up = () => {
          last = null;
          delete box.dataset.dragging;
        };
        box.addEventListener("pointerdown", down);
        box.addEventListener("pointermove", move);
        box.addEventListener("pointerup", up);
        box.addEventListener("pointercancel", up);
        io.observe(box);
        ro.observe(cv);
        detach = () => {
          io.disconnect();
          ro.disconnect();
          box.removeEventListener("pointerdown", down);
          box.removeEventListener("pointermove", move);
          box.removeEventListener("pointerup", up);
          box.removeEventListener("pointercancel", up);
          up();
        };
      });
    });
    return () => {
      disposed = true;
      cancel();
      unqueue();
      detach();
      scene.current?.dispose();
      scene.current = null;
    };
  }, [flat]);

  // scrolling past turns the car a little
  useDeskFx(
    ({ ScrollTrigger }) => {
      const el = root.current;
      if (!el) return;
      ScrollTrigger.create({ trigger: el, start: "top bottom", end: "bottom top", onUpdate: (st) => scene.current?.setScroll(st.progress - 0.5) });
    },
    { scope: root },
  );

  /** Hover lights a system; a click or a chip also swings the camera round to it. */
  const select = (id: SystemId, swing = true) => {
    scene.current?.select(id, swing);
    picked.current = id;
    setActive(id);
  };

  return (
    <div ref={root} data-tool className="grid gap-10 max-md:grid-cols-[minmax(0,1fr)] max-md:gap-3 lg:grid-cols-[1fr_20rem] lg:gap-10">
      <div className="relative">
        <div ref={view} className={clsx("relative aspect-[16/9] select-none lg:-mt-14 lg:aspect-[8/5]", live && "cursor-grab data-[dragging]:cursor-grabbing")}>
          <div className={clsx("absolute inset-0 transition-opacity duration-700", live && "opacity-0")}>
          {/* eslint-disable-next-line @next/next/no-img-element -- pre-sized transparent stills (next/image would only re-encode them) */}
          <img
            key={active}
            src={still(active).src}
            srcSet={still(active).srcSet}
            sizes="(min-width: 1024px) 60vw, 100vw"
            alt={t("X-ray diagram of a car showing its main systems. The {system} system is highlighted.", { system: current.label.toLowerCase() })}
            loading="lazy"
            decoding="async"
            className="anim-fade absolute inset-0 size-full object-contain lg:object-cover"
            style={{ ["--d" as string]: "-0.1s" }}
          />
          </div>
          <canvas ref={canvas} aria-hidden className={clsx("absolute inset-0 hidden size-full transition-opacity duration-700 lg:block", live ? "opacity-100" : "opacity-0")} />
          {/* numbered markers on the parts (live 3D only; the chips below do the same for everyone) */}
          <div aria-hidden={!live} className={clsx("absolute inset-0", !live && "invisible")}>
            {systems.map((s, i) => (
              <button
                key={s.id}
                type="button"
                data-mark={s.id}
                tabIndex={-1}
                aria-label={t("Show {system}", { system: s.label })}
                onPointerEnter={() => select(s.id, false)}
                onClick={() => select(s.id)}
                className="absolute left-0 top-0 -ml-3 -mt-3 flex size-6 items-center justify-center rounded-full transition-opacity duration-300"
              >
                <span
                  className={clsx(
                    "flex size-[1.15rem] items-center justify-center rounded-full border font-mono text-[0.62rem] font-medium transition-colors",
                    active === s.id ? "border-signal bg-signal text-asphalt shadow-[0_0_0_6px_rgb(255_91_31/0.18)]" : "border-chalk/70 bg-asphalt/80 text-chalk hover:border-signal",
                  )}
                >
                  {i + 1}
                </span>
              </button>
            ))}
          </div>
          <p className="pointer-events-none absolute bottom-0 left-0 flex items-center gap-4 font-mono text-[0.68rem] uppercase tracking-[0.18em] text-muted max-md:text-[0.6rem]">
            {t("Wheelbase 2,830 mm")}
            {live && <span className="text-chalk/70">· {t("Drag to turn")}</span>}
          </p>
        </div>

        {/* System chips (touch-friendly + keyboard) */}
        <div className="mt-6 flex flex-wrap gap-2 max-md:rail max-md:-mx-[var(--gutter)] max-md:mt-3 max-md:flex-nowrap" role="group" aria-label={t("Car systems")}>
          {systems.map((s, i) => (
            <button
              key={s.id}
              type="button"
              onClick={() => select(s.id)}
              aria-pressed={active === s.id}
              className={clsx(
                "min-h-11 border px-3.5 font-mono text-[0.7rem] uppercase tracking-[0.12em] transition-colors max-md:shrink-0 max-md:whitespace-nowrap",
                active === s.id ? "border-signal bg-signal text-asphalt" : "border-line text-muted hover:border-line-strong hover:text-fg",
              )}
            >
              {i + 1}. {s.label}
            </button>
          ))}
        </div>
      </div>

      {/* Detail panel */}
      <div className="relative flex flex-col justify-between gap-8 border border-line bg-bg/60 p-6 backdrop-blur max-md:min-h-[17.5rem] max-md:gap-3 max-md:p-3.5 phone:backdrop-blur-none lg:p-8" aria-live="polite">
        <div key={current.id} className="anim-fade" style={{ ["--d" as string]: "-0.1s" }}>
          <p className="font-mono text-xs uppercase tracking-[0.16em] text-signal">{t("System {n} / {total}", { n: systems.indexOf(current) + 1, total: systems.length })}</p>
          <h3 className="t-h3 mt-4 text-[2rem] max-md:mt-2 max-md:text-[1.5rem]">{current.label}</h3>
          <p className="mt-4 leading-relaxed text-muted max-md:mt-2 max-md:text-[0.9375rem] max-md:leading-snug">{current.blurb}</p>
          <p className="t-eyebrow mt-8 text-faint max-md:mt-3">{t("Watch for")}</p>
          <ul className="mt-3 flex flex-col gap-2 max-md:mt-1.5 max-md:flex-row max-md:flex-wrap max-md:gap-x-3 max-md:gap-y-1">
            {current.watch.map((w) => (
              <li key={w} className="flex items-center gap-3 text-sm">
                <span className="stripe !w-3" aria-hidden />
                {w}
              </li>
            ))}
          </ul>
        </div>
        <div className="flex items-end justify-between gap-4 border-t border-line pt-6 max-md:pt-3">
          <p>
            <span className="block font-mono text-[0.7rem] uppercase tracking-[0.14em] text-faint">{t("From")}</span>
            <span className="font-display text-4xl font-extrabold [--wdth:80] max-md:text-[1.75rem]">{current.from}</span>
          </p>
          <Link href={`/services/${current.service}`} className="btn btn-signal group !min-h-11 !px-4">
            {t("Details")} <ArrowRight className="transition-transform group-hover:translate-x-1" />
          </Link>
        </div>
      </div>
    </div>
  );
}
