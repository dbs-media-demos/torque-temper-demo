import clsx from "clsx";
import type { Review } from "@/content/reviews";
import { Stars } from "@/components/ui/Bits";
import { Google } from "@/components/ui/Icons";

export function ReviewCard({ review, className, job }: { review: Review; className?: string; job?: string }) {
  const initials = review.name
    .split(" ")
    .map((p) => p[0])
    .join("");
  return (
    <figure className={clsx("flex flex-col gap-5 border border-line bg-surface p-6 max-md:gap-2 max-md:p-3", className)}>
      <div className="flex items-center justify-between gap-3">
        <Stars value={review.rating} />
        {job && <span className="mr-auto truncate font-mono text-[0.625rem] uppercase tracking-[0.08em] text-muted">{job}</span>}
        <Google width={16} height={16} />
      </div>
      <blockquote className="flex-1 leading-relaxed max-md:text-[0.9375rem] max-md:leading-snug">&ldquo;{review.text}&rdquo;</blockquote>
      <figcaption className="flex items-center gap-3 border-t border-line pt-4 max-md:gap-2.5 max-md:pt-2">
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-surface-2 font-mono text-xs max-md:size-8 max-md:text-[0.66rem]">{initials}</span>
        <span className="flex min-w-0 flex-col text-sm leading-tight max-md:text-[0.8125rem]">
          <span className="font-medium">{review.name}</span>
          <span className="text-muted">
            {review.car} · {review.area}
          </span>
        </span>
        <span className="ml-auto text-right font-mono text-[0.66rem] uppercase tracking-[0.1em] text-faint max-md:text-[0.5625rem] max-md:tracking-[0.04em]">{review.date}</span>
      </figcaption>
    </figure>
  );
}
