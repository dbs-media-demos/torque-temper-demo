import type { Biz } from "./biz";

export type T = (text: string, vars?: Record<string, string | number>) => string;
export type Dict = Record<string, string> | null;

/**
 * Text in the page's language: keys are the English text itself, so a missing translation falls
 * back to English. `{name}` placeholders are filled from `vars`. Free of the dictionaries, so it
 * is safe to import from client components.
 */
export function makeT(dict: Dict, warnMissing = false): T {
  return (text, vars) => {
    let out = dict?.[text] ?? text;
    if (warnMissing && dict && !(text in dict) && process.env.NODE_ENV !== "production") console.warn("[i18n] no Serbian for:", JSON.stringify(text));
    if (vars) out = out.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m));
    return out;
  };
}

/** 4.9 → "4,9" in Serbian */
export const num = (biz: Pick<Biz, "lang">, n: number) => (biz.lang === "sr" ? String(n).replace(".", ",") : String(n));
