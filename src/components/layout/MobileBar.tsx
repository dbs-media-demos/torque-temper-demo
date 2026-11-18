"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import clsx from "clsx";
import { Phone, ArrowRight } from "@/components/ui/Icons";
import { useBiz, useT } from "@/components/preview/BizContext";
import { telOf } from "@/lib/biz";

/**
 * Sticky Call + Book bar on phones, solid so nothing shows through it. On the homepage it waits
 * until the hero's own Call button has scrolled away: the first screen never says "call" twice.
 */
export function MobileBar() {
  const biz = useBiz();
  const t = useT();
  const pathname = usePathname();
  const heroCall = !!biz.phone && (pathname === "/" || pathname === "/v2" || pathname.startsWith("/for/"));
  const [hidden, setHidden] = useState(heroCall);

  useEffect(() => {
    const el = document.getElementById("hero-call");
    if (!el) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setHidden(false);
      return;
    }
    const io = new IntersectionObserver(([entry]) => setHidden(entry.isIntersecting));
    io.observe(el);
    return () => io.disconnect();
  }, [pathname]);

  return (
    <div
      style={{ viewTransitionName: "mobile-bar" }}
      inert={hidden}
      className={clsx(
        "theme-dark fixed inset-x-0 bottom-0 z-[100] grid gap-2 border-t border-line !bg-asphalt p-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] transition-transform duration-300 ease-[var(--ease-out-expo)] md:hidden phone:!grid",
        biz.phone ? "grid-cols-[minmax(0,1fr)_auto]" : "grid-cols-1",
        hidden && "translate-y-full",
      )}
    >
      {biz.phone && (
        <a href={telOf(biz)} className="btn btn-ghost !min-h-12 w-full !px-3 !tracking-[0.06em]">
          <Phone /> {biz.phoneDisplay}
        </a>
      )}
      <Link href="/book" className="btn btn-signal !min-h-12 w-full !px-4">
        {t("Book")} <ArrowRight />
      </Link>
    </div>
  );
}
