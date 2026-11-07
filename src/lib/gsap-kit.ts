import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

/**
 * GSAP itself. Only ever reached through `loadGsap()` / `useDeskFx()` in lib/gsap, so phones
 * never download it.
 */
gsap.registerPlugin(ScrollTrigger);
gsap.defaults({ ease: "expo.out", duration: 1.1 });

export { gsap, ScrollTrigger };

/** SplitText is loaded on demand (first below-the-fold headline) to keep it out of the initial bundle. */
export const loadSplitText = () =>
  import("gsap/SplitText").then(({ SplitText }) => {
    gsap.registerPlugin(SplitText);
    return SplitText;
  });
