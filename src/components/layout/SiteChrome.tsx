import type { ReactNode } from "react";
import { Header } from "./Header";
import { Footer } from "./Footer";
import { MobileBar } from "./MobileBar";
import { DemoPill } from "./DemoPill";
import { PhoneRise } from "./PhoneRise";
import { services } from "@/content/services";
import { defaultBiz, type Biz } from "@/lib/biz";
import { tOf } from "@/lib/i18n";

/** Header, page, footer, the phone bar and the demo pill. Client parts read the business from BizProvider. */
export function SiteChrome({ children, biz }: { children: ReactNode; biz?: Biz }) {
  const t = tOf(biz ?? defaultBiz);
  const menu = services.map((s) => ({ slug: s.slug, image: s.image, name: t(s.name), priceFrom: t(s.priceFrom), eyebrow: t(s.eyebrow), tagline: t(s.tagline), spec: t(s.spec) }));
  return (
    <>
      <a href="#main" className="btn btn-signal fixed left-4 top-4 z-[300] -translate-y-24 focus:translate-y-0">
        {t("Skip to content")}
      </a>
      <Header services={menu} />
      {children}
      <Footer biz={biz} />
      <MobileBar />
      <DemoPill />
      <PhoneRise />
    </>
  );
}
