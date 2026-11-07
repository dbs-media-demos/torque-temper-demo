"use client";

import { useEffect, useLayoutEffect, type RefObject } from "react";

/** Below 768 px or touch: stacked layouts, no scroll scenes. Same query as the `phone:` CSS variant. */
export const PHONE_MQ = "(max-width: 767.98px), (hover: none), (pointer: coarse)";

export const isPhone = () => typeof window !== "undefined" && window.matchMedia(PHONE_MQ).matches;

export const prefersReducedMotion = () =>
  typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export const isTouch = () => typeof window !== "undefined" && window.matchMedia("(hover: none), (pointer: coarse)").matches;

/** Element starts below the visible viewport (safe to hide it for a reveal). */
export const belowFold = (el: Element) => el.getBoundingClientRect().top > window.innerHeight * 0.92;

export type GsapKit = typeof import("./gsap-kit");

let kit: Promise<GsapKit> | undefined;

/** GSAP + ScrollTrigger in their own chunk, fetched the first time a desktop effect asks for it. */
export const loadGsap = () => (kit ??= import("./gsap-kit"));

const useIsoLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

/**
 * Desktop scroll scenes. `setup` runs in a gsap.context (selectors scoped to `scope`, everything
 * reverted on unmount), like useGSAP, but phones and reduced motion never load GSAP at all: they
 * keep the resting state the markup already renders. Crossing the phone query (a resized window)
 * sets the scene up or reverts it.
 */
export function useDeskFx(setup: (kit: GsapKit) => unknown, { scope }: { scope?: RefObject<Element | null> } = {}) {
  useIsoLayoutEffect(() => {
    const mq = window.matchMedia(PHONE_MQ);
    let ctx: { revert: () => void } | undefined;
    let run = 0;
    const sync = () => {
      const id = ++run;
      ctx?.revert();
      ctx = undefined;
      if (mq.matches || prefersReducedMotion()) return;
      // Promise callbacks fire in call order, so effects keep creating ScrollTriggers in page order.
      loadGsap().then((k) => {
        if (id === run) ctx = k.gsap.context(() => setup(k), scope?.current ?? undefined);
      });
    };
    sync();
    mq.addEventListener("change", sync);
    return () => {
      run++;
      mq.removeEventListener("change", sync);
      ctx?.revert();
    };
    // Runs once per mount, like useGSAP without dependencies.
  }, []);
}
