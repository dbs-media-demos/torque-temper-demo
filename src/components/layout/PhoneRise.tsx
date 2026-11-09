"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { isPhone, prefersReducedMotion } from "@/lib/gsap";

/**
 * Phones: each section's content gives one small fade-and-rise the first time it scrolls in.
 * Sections already on screen are left alone, and only opacity/transform change, so nothing moves.
 */
export function PhoneRise() {
  const pathname = usePathname();

  useEffect(() => {
    if (!isPhone() || prefersReducedMotion()) return;
    // Measure the sections, not their content: a section held off screen (globals.css) keeps its
    // content unlaid-out, and asking for the content's position would lay it all out at once.
    const targets = Array.from(document.querySelectorAll<HTMLElement>("main section"))
      .filter((s) => s.getBoundingClientRect().top > window.innerHeight)
      .map((s) => s.querySelector<HTMLElement>(":scope > .wrap"))
      .filter((el): el is HTMLElement => !!el);
    const io = new IntersectionObserver(
      (entries) => {
        for (const { isIntersecting, target } of entries) {
          if (!isIntersecting) continue;
          io.unobserve(target);
          target.classList.replace("rise-wait", "rise-in");
        }
      },
      { rootMargin: "0px 0px -6% 0px" },
    );
    targets.forEach((el) => {
      el.classList.add("rise-wait");
      io.observe(el);
    });
    return () => {
      io.disconnect();
      targets.forEach((el) => el.classList.remove("rise-wait", "rise-in"));
    };
  }, [pathname]);

  return null;
}
