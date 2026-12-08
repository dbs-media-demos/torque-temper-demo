"use client";

import clsx from "clsx";
import { Star } from "./Icons";
import { useBiz, useT } from "@/components/preview/BizContext";
import { num } from "@/lib/t";

/** Star row; screen readers hear the rating in the page's language. */
export function Stars({ value = 5, className }: { value?: number; className?: string }) {
  const biz = useBiz();
  const t = useT();
  return (
    <span className={clsx("inline-flex gap-0.5 text-signal", className)} aria-label={t("{value} out of 5 stars", { value: num(biz, value) })} role="img">
      {Array.from({ length: 5 }, (_, i) => (
        <Star key={i} filled={i < Math.round(value)} />
      ))}
    </span>
  );
}
