"use client";

/**
 * The only door to three.js. Nothing imports a 3D module statically: callers run `after3DGate`
 * in an effect, and the `import()` happens inside its callback, so phones, tablets, reduced
 * motion and Save-Data never download a byte of it.
 */
export const DESKTOP_3D_QUERY = "(min-width: 1024px) and (hover: hover) and (pointer: fine)";

/**
 * Every scene stays a still for the rest of the visit once a scene couldn't get a real GPU, or ran
 * slow on two page loads. One slow start (a single frame over 100 ms while the page, the fonts or
 * the next scene were still loading) only costs that page load: on 18 Nov a refresh right after
 * the first visit came back with the still and no braking intro, and stayed that way in the tab.
 */
const NO_3D = "tt-3d";
const SLOW = "tt-3d-slow";
const SLOW_LIMIT = 2;

// This page load ran slow: the scenes after it stay stills too (counted once per load)
let slowHere = false;

export function markNo3D(why: "gpu" | "slow") {
  try {
    if (why === "gpu") sessionStorage.setItem(NO_3D, why);
    else if (!slowHere) sessionStorage.setItem(SLOW, String(Number(sessionStorage.getItem(SLOW) || 0) + 1));
  } catch {}
  if (why === "slow") slowHere = true;
}

const saidNo = () => {
  if (slowHere) return true;
  try {
    // only "gpu" counts under the old key: a tab's "slow" from before this change doesn't hold
    return sessionStorage.getItem(NO_3D) === "gpu" || Number(sessionStorage.getItem(SLOW) || 0) >= SLOW_LIMIT;
  } catch {
    return false;
  }
};

export function can3D() {
  if (typeof window === "undefined") return false;
  if (saidNo() && !stillMode()) return false;
  if (!window.matchMedia(DESKTOP_3D_QUERY).matches) return false;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return false;
  const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  if (conn?.saveData) return false;
  return typeof WebGL2RenderingContext !== "undefined";
}

/**
 * After the page has loaded (and the browser has had a breath), call `yes` on a big screen with a
 * mouse, otherwise `no`. Returns a cancel function.
 */
export function after3DGate(yes: () => void, no?: () => void) {
  let cancelled = false;
  let idle = 0;
  let timer = 0;
  const run = () => {
    if (cancelled) return;
    if (can3D()) yes();
    else no?.();
  };
  const onLoad = () => {
    if (typeof window.requestIdleCallback === "function") idle = window.requestIdleCallback(run, { timeout: 600 });
    else timer = window.setTimeout(run, 120);
  };
  if (document.readyState === "complete") onLoad();
  else window.addEventListener("load", onLoad, { once: true });
  return () => {
    cancelled = true;
    window.removeEventListener("load", onLoad);
    // each id with its own cancel: an idle-callback id passed to clearTimeout can kill an unrelated timer
    if (idle) window.cancelIdleCallback(idle);
    if (timer) window.clearTimeout(timer);
  };
}

const idle = () =>
  new Promise<void>((r) => (typeof window.requestIdleCallback === "function" ? window.requestIdleCallback(() => r(), { timeout: 1500 }) : window.setTimeout(r, 200)));

type Job = { order: number; run: () => Promise<unknown>; cancelled: boolean };
const jobs: Job[] = [];
let draining = false;

/**
 * Scenes warm up one at a time, in page order (`order`), each in an idle moment after the one
 * before it is ready and has passed its frame check, so building one never janks another.
 * Only call it from inside an `after3DGate` callback. Returns a cancel function.
 */
export function warmInTurn(order: number, run: () => Promise<unknown>) {
  const job: Job = { order, run, cancelled: false };
  jobs.push(job);
  jobs.sort((a, b) => a.order - b.order);
  if (!draining) {
    draining = true;
    (async () => {
      while (jobs.length) {
        await idle();
        const next = jobs.shift()!;
        // a scene before this one ran slow: this one stays a still too
        if (next.cancelled || (saidNo() && !stillMode())) continue;
        await next.run().catch(() => null);
      }
      draining = false;
    })();
  }
  return () => {
    job.cancelled = true;
  };
}

/** `?still=…` in the URL: the stills script asks the 3D scenes for one finished, resting frame. */
export const stillMode = () => (typeof window === "undefined" ? null : new URLSearchParams(window.location.search).get("still"));
