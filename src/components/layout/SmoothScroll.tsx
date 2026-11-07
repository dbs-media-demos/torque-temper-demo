"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import type Lenis from "lenis";
import { loadGsap, prefersReducedMotion, isPhone, type GsapKit } from "@/lib/gsap";

declare global {
  interface Window {
    __lenis?: Lenis;
  }
}

/** Lenis smooth scrolling on desktop only, driven by GSAP's ticker so ScrollTrigger stays in sync. */
export function SmoothScroll() {
  const pathname = usePathname();

  useEffect(() => {
    if (prefersReducedMotion() || isPhone()) return;
    let lenis: Lenis | null = null;
    let dead = false;
    let kit: GsapKit | undefined;
    const tick = (time: number) => lenis?.raf(time * 1000);
    // Loaded after hydration: desktop-only, never on the critical path.
    Promise.all([import("lenis"), loadGsap()]).then(([{ default: L }, k]) => {
      if (dead) return;
      kit = k;
      lenis = new L({ lerp: 0.1, anchors: { offset: -80 } });
      window.__lenis = lenis;
      lenis.on("scroll", k.ScrollTrigger.update);
      k.gsap.ticker.add(tick);
      k.gsap.ticker.lagSmoothing(0);
    });
    return () => {
      dead = true;
      kit?.gsap.ticker.remove(tick);
      lenis?.destroy();
      delete window.__lenis;
    };
  }, []);

  useEffect(() => {
    window.__lenis?.resize();
    if (isPhone() || prefersReducedMotion()) return;
    const id = window.setTimeout(() => loadGsap().then(({ ScrollTrigger }) => ScrollTrigger.refresh()), 400);
    return () => window.clearTimeout(id);
  }, [pathname]);

  return null;
}
