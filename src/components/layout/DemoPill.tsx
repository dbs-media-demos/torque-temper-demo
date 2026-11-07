"use client";

import { useEffect, useState } from "react";
import { Close } from "@/components/ui/Icons";
import { LogoMark } from "@/components/brand/Logo";
import { site } from "@/lib/site";
import { useBiz, useT } from "@/components/preview/BizContext";
import { isPhone } from "@/lib/gsap";

const KEY = "tt-demo-pill-dismissed";

/**
 * Small, dismissible "concept site" credit linking to Scale by Noon. Fixed in the corner on
 * desktop. On phones it lives at the top of the page, under the header, in a strip the page
 * heroes leave free, so it covers nothing and scrolls away with the page.
 */
export function DemoPill() {
  const biz = useBiz();
  const t = useT();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    let dismissed = false;
    try {
      dismissed = sessionStorage.getItem(KEY) === "1";
    } catch {}
    const id = window.setTimeout(() => setVisible(!dismissed), isPhone() ? 0 : 1600);
    return () => window.clearTimeout(id);
  }, []);

  if (!visible) return null;

  return (
    <div
      style={{ viewTransitionName: "demo-pill" }}
      className="anim-fade fixed bottom-20 left-3 z-[105] flex items-center rounded-full border border-white/15 bg-asphalt/90 text-chalk shadow-2xl backdrop-blur-xl md:bottom-5 md:left-5 phone:absolute phone:bottom-auto phone:left-[var(--gutter)] phone:top-[calc(var(--header-h)+0.25rem)] phone:max-w-[calc(100vw-2*var(--gutter))] phone:shadow-none phone:backdrop-blur-none"
    >
      <a href={site.agencyUrl} target="_blank" rel="noopener" className="flex min-h-11 min-w-0 items-center gap-2 py-2 pl-3 pr-1 font-mono text-[0.6rem] sm:text-[0.68rem] uppercase tracking-[0.12em] phone:min-h-9 phone:py-1 phone:tracking-[0.08em]">
        <LogoMark className="size-4" />
        {biz.preview ? (
          <span className="min-w-0 truncate">{t("Preview for {name} · by {agency}", { name: biz.shortName, agency: site.agencyName })}</span>
        ) : (
          <>
            <span className="sm:hidden">Concept by {site.agencyName}</span><span className="hidden sm:inline">Concept site by {site.agencyName}</span>
          </>
        )}{" "}
        <span aria-hidden>↗</span>
      </a>
      <button
        type="button"
        aria-label={t("Dismiss concept site notice")}
        className="grid size-11 shrink-0 place-items-center rounded-full text-chalk/70 hover:text-chalk phone:size-9"
        onClick={() => {
          setVisible(false);
          try {
            sessionStorage.setItem(KEY, "1");
          } catch {}
        }}
      >
        <Close width={14} height={14} />
      </button>
    </div>
  );
}
