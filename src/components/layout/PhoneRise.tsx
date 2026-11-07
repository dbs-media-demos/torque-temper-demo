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
    const targets = Array.from(document.querySelectorAll<HTMLElement>("main section"))
      .map((s) => s.querySelector<HTMLElement>(":scope > .wrap"))
      .filter((el): el is HTMLElement => !!el && el.getBoundingClientRect().top > window.innerHeight);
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
