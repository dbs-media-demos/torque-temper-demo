"use client";

import { createContext, useContext, useMemo, type ReactNode } from "react";
import { defaultBiz, type Biz } from "@/lib/biz";
import { makeT, type Dict } from "@/lib/t";

const BizContext = createContext<Biz>(defaultBiz);
const DictContext = createContext<Dict>(null);

/** Client components read the business from here; without a provider it's the concept shop. */
export function BizProvider({ biz, dict, children }: { biz: Biz; dict: Dict; children: ReactNode }) {
  return (
    <BizContext.Provider value={biz}>
      <DictContext.Provider value={dict}>{children}</DictContext.Provider>
    </BizContext.Provider>
  );
}

export const useBiz = () => useContext(BizContext);

/** `t("English text")` in the page's language (see lib/i18n). */
export function useT() {
  const biz = useBiz();
  const dict = useContext(DictContext);
  return useMemo(() => makeT(dict, biz.lang === "sr"), [dict, biz.lang]);
}
