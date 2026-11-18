import clsx from "clsx";
import { Eyebrow, CallButton } from "@/components/ui/Bits";
import { ArrowRight } from "@/components/ui/Icons";
import { DAY_NAMES, fmtTime } from "@/lib/hours";
import { areasOf, type Biz } from "@/lib/biz";
import { tOf } from "@/lib/i18n";
import { DriveIn } from "@/components/ui/ShopTouches";

/**
 * A preview's "where we are": the business's real address on a Google map, its hours and a
 * directions link, in place of the concept shop's stylized East Dallas map.
 */
export function PreviewMap({ biz, className }: { biz: Biz; className?: string }) {
  const query = [biz.name, biz.address.full].filter(Boolean).join(", ");
  const embed = `https://maps.google.com/maps?q=${encodeURIComponent(query)}&z=15&output=embed`;
  const directions = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(query)}`;
  const week = biz.hours ? [...biz.hours.slice(1), biz.hours[0]] : [];
  const t = tOf(biz);
  const f = (time: string) => fmtTime(time, biz.lang);

  return (
    <section aria-labelledby="area-title" className={clsx("theme-chalk py-24 lg:py-32", className)}>
      <div className="wrap grid gap-14 lg:grid-cols-[0.8fr_1.2fr] lg:items-center">
        <div>
          <Eyebrow>{t("Where we are")}</Eyebrow>
          <h2 id="area-title" className="t-h2 mt-5 max-w-[12ch] max-md:mt-3 max-md:max-w-none">
            {t("Minutes from {area} driveways.", { area: biz.area })}
          </h2>
          {biz.address.full && <p className="t-lead mt-6 max-w-md text-muted max-md:mt-3">{biz.address.full}</p>}
          {areasOf(biz).length > 1 && (
            <div className="mt-8 max-md:mt-3">
              <p className="t-eyebrow text-faint">{t("Drivers come in from")}</p>
              <ul className="mt-3 flex flex-wrap gap-2 max-md:mt-2 max-md:gap-1.5">
                {areasOf(biz).map((a) => (
                  <li key={a} className="border border-line px-3 py-1.5 font-mono text-xs uppercase tracking-[0.12em] max-md:px-2 max-md:py-1 max-md:text-[0.6875rem]">
                    {a}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {week.length > 0 && (
            <dl className="mt-10 grid grid-cols-[auto_1fr] gap-x-8 max-md:!mt-3 border-t border-line font-mono text-sm uppercase tracking-[0.1em]">
              {week.map((h) => (
                <div key={h.day} className="contents">
                  <dt className="border-b border-line py-3 text-muted max-md:py-1 max-md:text-xs">{DAY_NAMES[biz.lang][h.day]}</dt>
                  <dd className="border-b border-line py-3 text-right max-md:py-1 max-md:text-xs">
                    {h.open === "00:00" && h.close === "23:59" ? t("Open 24 hours") : h.open && h.close ? `${f(h.open)} – ${f(h.close)}` : t("Closed")}
                  </dd>
                </div>
              ))}
            </dl>
          )}
          <div className="mt-10 flex flex-wrap gap-3 max-md:!mt-3 max-md:gap-2">
            <a href={directions} target="_blank" rel="noopener" className="btn btn-signal group">
              {t("Get directions")} <ArrowRight className="transition-transform duration-500 group-hover:translate-x-1" />
            </a>
            <CallButton />
          </div>
        </div>
        <div>
        <div className="relative aspect-[4/3] overflow-hidden border border-line bg-graphite max-md:aspect-[16/10]">
          <iframe
            src={embed}
            title={t("Map: {place}", { place: query })}
            loading="lazy"
            referrerPolicy="no-referrer-when-downgrade"
            className="absolute inset-0 size-full border-0 grayscale-[0.35]"
          />
        </div>
        <DriveIn className="mt-4 max-md:hidden" />
        </div>
      </div>
    </section>
  );
}
