import type { Faq } from "@/content/services";
import { JsonLd } from "@/components/seo/JsonLd";
import { faqSchema, graph } from "@/lib/schema";
import { Plus } from "@/components/ui/Icons";

/** Native <details> accordion: keyboard-accessible, find-in-page friendly, content always in the HTML. */
export function FaqList({ items, schema = true }: { items: Faq[]; schema?: boolean }) {
  return (
    <div className="border-t border-line">
      {schema && <JsonLd data={graph(faqSchema(items))} />}
      {items.map((f) => (
        <details key={f.q} className="group border-b border-line">
          <summary className="flex min-h-16 cursor-pointer list-none items-center justify-between gap-6 py-5 text-left text-lg font-medium transition-colors hover:text-signal max-md:min-h-14 max-md:gap-4 max-md:py-2.5 max-md:text-base max-md:leading-snug [&::-webkit-details-marker]:hidden">
            {f.q}
            {/* A hex nut: opening a question gives it a half turn */}
            <span className="relative grid size-10 shrink-0 place-items-center transition-colors duration-500 group-open:text-signal max-md:size-9">
              <svg viewBox="0 0 40 40" aria-hidden className="absolute inset-0 size-full text-line-strong transition-[rotate,color] duration-700 ease-[var(--ease-out-expo)] group-open:rotate-180 group-open:text-signal">
                <polygon points="20,1.5 36,10.75 36,29.25 20,38.5 4,29.25 4,10.75" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" />
              </svg>
              <Plus className="transition-transform duration-500 group-open:rotate-45" />
            </span>
          </summary>
          <p className="faq-answer max-w-3xl pb-6 pr-14 leading-relaxed text-muted max-md:pb-3.5 max-md:pr-2 max-md:text-[0.9375rem] max-md:leading-snug">{f.a}</p>
        </details>
      ))}
    </div>
  );
}
