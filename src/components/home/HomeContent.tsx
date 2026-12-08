import Link from "next/link";
import type { ReactNode } from "react";
import clsx from "clsx";
import { PageShell } from "@/components/layout/PageShell";
import { Hero } from "@/components/home/Hero";
import { HeroDisc } from "@/components/home/HeroDisc";
import { TrustStrip } from "@/components/home/TrustStrip";
import { PhotoApproval } from "@/components/home/PhotoApproval";
import { ServiceRows } from "@/components/home/ServiceRows";
import { CarDiagram } from "@/components/home/CarDiagram";
import { DayInBays } from "@/components/home/DayInBays";
import { ReviewsMarquee } from "@/components/home/ReviewsMarquee";
import { PriceWall } from "@/components/home/PriceWall";
import { SymptomFinder } from "@/components/interactive/SymptomFinder";
import { AreaMap } from "@/components/sections/AreaMap";
import { Amenities } from "@/components/sections/Amenities";
import { FaqList } from "@/components/sections/Faq";
import { CtaBand } from "@/components/sections/CtaBand";
import { StretchHeading } from "@/components/ui/StretchHeading";
import { Eyebrow } from "@/components/ui/Bits";
import { ArrowRight } from "@/components/ui/Icons";
import { services } from "@/content/services";
import { areas, mapAreas } from "@/content/areas";
import { dayInTheBays, generalFaqs } from "@/content/general";
import { defaultBiz, type Biz } from "@/lib/biz";
import { tOf } from "@/lib/i18n";
import { localFaqs, localServices } from "@/i18n/content";
import { PreviewMap } from "@/components/preview/PreviewMap";
import { DriveIn, Ratchet } from "@/components/ui/ShopTouches";
import { Dipstick } from "@/components/ui/Dipstick";

const homeFaqs = [generalFaqs[0].items[0], generalFaqs[1].items[0], generalFaqs[2].items[0], generalFaqs[2].items[2]];

/**
 * The homepage sections. The concept site renders them as is; a personalised preview
 * (/for/<token>) passes the real business, and the service-area block becomes their map.
 * `hero`: "3d" is `/` (the brake corner and the X-ray car in three.js on desktop); "flat" is /v2,
 * the same page without any 3D (a canvas 2D brake disc, the car as its stills, no three.js at all).
 */
export function HomeContent({ biz = defaultBiz, hero = "3d", children }: { biz?: Biz; hero?: "3d" | "flat"; children?: ReactNode }) {
  const t = tOf(biz);
  const sr = biz.preview && biz.lang === "sr";
  return (
    /* Phones reorder with CSS (DOM and desktop stay as they are): services and common problems,
       proof, reviews naming the job, prices, photos, then the form. */
    <PageShell className="home-hold phone:flex phone:flex-col">
      {children}
      {hero === "flat" ? <HeroDisc className="phone:order-1" /> : <Hero className="phone:order-1" />}
      <TrustStrip biz={biz} className="phone:order-4" />
      <PhotoApproval className="phone:order-7" />

      {/* What we fix */}
      <section aria-labelledby="fix-title" className="theme-dark overflow-hidden py-24 lg:py-32 phone:order-2">
        <div className="wrap">
          <Eyebrow>{t("Services")}</Eyebrow>
          {/* "Šta popravljamo" is far longer than "What we fix": smaller type so POPRAVLJAMO fits a phone.
              The ratchet sits beside the eyebrow on phones, then by whichever line is short (FIX below,
              ŠTA on top), sized under one line height so it never touches the other line. */}
          <div className="relative">
            <h2
              id="fix-title"
              className={clsx(
                "mt-6 font-display font-black uppercase leading-[0.82] [--wdth:100] max-md:mt-3",
                sr ? "text-[clamp(2.4rem,10vw,15rem)] max-md:text-[2.2rem] max-md:[--wdth:80]" : "text-[clamp(3.6rem,15vw,15rem)] max-md:text-[2.75rem]",
              )}
            >
              {t("What we fix")}
            </h2>
            <Ratchet
              className={clsx(
                "absolute -top-14 right-0 size-12 text-fg max-md:-top-10 max-md:size-9",
                sr ? "md:top-0 md:size-[min(8vw,8rem)]" : "md:top-auto md:bottom-0 md:size-[min(11vw,10rem)]",
              )}
            />
          </div>
          <div className="mt-14 max-md:mt-3">
            <ServiceRows items={localServices(t, services).map(({ slug, image, word, eyebrow, priceFrom, priceUnit, spec }) => ({ slug, image, word, eyebrow, priceFrom, priceUnit, spec }))} />
          </div>
        </div>
      </section>

      {/* X-ray car */}
      {/* Desktop: the car starts right under the heading (its canvas tucks up into the heading's
          bottom margin, where the scene is only empty floor) with the system card beside it. */}
      <section aria-labelledby="xray-title" className="theme-graphite blueprint relative overflow-hidden py-24 lg:pb-28 lg:pt-24 phone:order-9">
        <div className="wrap">
          <div className="flex flex-wrap items-end justify-between gap-6 max-md:gap-2 lg:flex-nowrap">
            <div>
              <Eyebrow>{t("Inside your car")}</Eyebrow>
              <h2 id="xray-title" className="t-h2 mt-5 max-w-[16ch] max-md:mt-3 max-md:max-w-none lg:max-w-[19ch]">
                {t("Point at the problem. We'll take it from there.")}
              </h2>
            </div>
            <p className="max-w-sm text-muted max-md:text-[0.9375rem] max-md:leading-snug lg:w-[20rem] lg:shrink-0">{t("Hover or tap a system to see what it does, what to watch for and what it usually costs.")}</p>
          </div>
          <div className="mt-14 lg:mt-8">
            <CarDiagram flat={hero === "flat"} />
          </div>
        </div>
      </section>

      {/* Symptom finder */}
      <section aria-labelledby="noise-title" className="theme-dark py-24 lg:py-32 phone:order-3">
        <div className="wrap">
          <div className="grid gap-6 lg:grid-cols-[1fr_auto] lg:items-end max-md:gap-2">
            <div>
              <Eyebrow>{t("Symptom finder")}</Eyebrow>
              <StretchHeading id="noise-title" className="mt-6 text-[clamp(3rem,9vw,9rem)] max-md:mt-3 max-md:text-[2.3rem] max-md:![--wdth:74]" from={64} to={100}>
                {t("What's that noise?")}
              </StretchHeading>
            </div>
            <p className="max-w-sm text-muted max-md:text-[0.9375rem] max-md:leading-snug">
              {t("Pick what your car is doing. You'll get the likely causes in plain English, a typical price and time, and a one-tap booking.")}
            </p>
          </div>
          <div className="mt-14 max-md:mt-3">
            <SymptomFinder />
          </div>
        </div>
      </section>

      <DayInBays frames={dayInTheBays} className="phone:order-8" />
      <PriceWall biz={biz} className="phone:order-6" />
      <ReviewsMarquee biz={biz} className="phone:order-5" />

      {biz.preview ? (
        <PreviewMap biz={biz} className="phone:order-10" />
      ) : (
        <>
      {/* Service area */}
      <section aria-labelledby="area-title" className="theme-chalk py-24 lg:py-32 phone:order-10">
        <div className="wrap grid gap-14 lg:grid-cols-[0.8fr_1.2fr] lg:items-center">
          <div>
            <Eyebrow>Where we are</Eyebrow>
            <h2 id="area-title" className="t-h2 mt-5 max-w-[12ch] max-md:mt-3 max-md:max-w-none">
              Minutes from East Dallas driveways.
            </h2>
            <p className="t-lead mt-6 max-w-md text-muted max-md:mt-3">
              Off Garland Road by White Rock Lake. Free shuttle within 5 miles, free pickup in Garland on repairs over $250.
            </p>
            <ul className="mt-10 border-t border-line">
              {areas.map((a) => (
                <li key={a.slug} className="border-b border-line">
                  <Link href={`/areas/${a.slug}`} className="group flex items-center justify-between gap-4 py-4 max-md:py-2">
                    <span className="t-h3 transition-colors group-hover:text-signal">{a.name}</span>
                    <span className="flex items-center gap-4 font-mono text-sm text-muted">
                      {a.drive}
                      <ArrowRight className="transition-transform group-hover:translate-x-1" />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <AreaMap areas={mapAreas} />
            <DriveIn className="mt-4 max-md:hidden" />
          </div>
        </div>
      </section>
        </>
      )}

      <Amenities biz={biz} className="phone:order-11" />

      <section aria-labelledby="faq-title" className="theme-dark border-t border-line py-24 lg:py-32 phone:order-12">
        <div className="wrap grid gap-12 lg:grid-cols-[0.8fr_1.2fr]">
          <div className="lg:flex lg:items-start lg:justify-between lg:gap-6">
          <div>
            <Eyebrow>{t("FAQ")}</Eyebrow>
            <h2 id="faq-title" className="t-h2 mt-5 max-w-[10ch] max-md:mt-3 max-md:max-w-none">
              {t("Straight answers.")}
            </h2>
            <Link href="/faq" className="t-eyebrow heat-link mt-8 inline-flex items-center gap-2 pb-1 text-muted hover:text-fg max-md:mt-3">
              {t("All questions")} <ArrowRight />
            </Link>
          </div>
            {/* opening a question tops up the oil, a notch each */}
            <Dipstick total={homeFaqs.length} className="mr-[6%] mt-2 hidden h-[21rem] shrink-0 text-fg lg:block" />
          </div>
          <FaqList items={localFaqs(t, homeFaqs)} />
        </div>
      </section>

      <CtaBand biz={biz} className="phone:order-13" />
    </PageShell>
  );
}
