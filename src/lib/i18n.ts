import type { Biz } from "./biz";
import { sr } from "@/i18n/sr";
import { enPreview } from "@/i18n/en-preview";
import { makeT, type Dict, type T } from "./t";

export { num, type T } from "./t";

/**
 * The concept site is English and passes text through untouched; a personalised preview uses the
 * Serbian dictionary (Serbian businesses) or a few English tweaks (the Texas-only lines, for shops
 * elsewhere). Server only: client components get the dictionary through BizProvider, which keeps
 * it out of the JS every visitor downloads.
 */
export const dictOf = (biz: Pick<Biz, "lang" | "preview">): Dict => (!biz.preview ? null : biz.lang === "sr" ? sr : enPreview);

export const tOf = (biz: Pick<Biz, "lang" | "preview">): T => makeT(dictOf(biz), biz.preview && biz.lang === "sr");
