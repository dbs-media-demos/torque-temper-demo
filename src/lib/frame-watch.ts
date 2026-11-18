/* Desktop only: imported inside the 3D gate's callback, never by a phone. */

/**
 * Watches a scene's first 2 s of continuous frames once it's on screen and calls `slow` (once) if
 * the computer can't carry it: under ~45 fps on average, a 3rd frame over 100 ms or one over 400 ms, or the scene
 * itself taking more than `maxCost` ms of script per frame on average (then the page's own scroll
 * scenes have no room left, even if the frame rate still holds). Frames after a pause (off screen,
 * hidden tab, an on-demand scene at rest) start a new run and the gap doesn't count.
 * `done` resolves when it has passed or failed.
 */
export function frameWatch(name: string, slow: () => void, { ms = 2000, minFps = 45, maxFrame = 100, maxCost = 4, grace = 5 } = {}) {
  // The first frames after a scene appears pay one-off costs (the GPU's first real draw, the canvas
  // fade starting): on 18 Nov a refresh's first frame took 371 ms on a PC that then ran 112 fps,
  // and the hero gave up its intro for the still. Those frames don't count.
  let warm = grace;
  let hitches = 0;
  let last = -1;
  let total = 0;
  let frames = 0;
  let cost = 0;
  let over = false;
  let finish = () => {};
  const done = new Promise<void>((r) => (finish = r));
  const end = (ok: boolean, why: string) => {
    over = true;
    performance.mark(`3d:${name}:watch`, { detail: { ok, why, fps: frames ? Math.round((frames * 1000) / total) : 0, cost: frames ? +(cost / frames).toFixed(2) : 0, frames } });
    finish();
    if (!ok) slow();
  };
  return {
    done,
    /** `t`: the rAF timestamp; `chained`: this frame was asked for by the previous one; `busy`: script ms it took. */
    tick(t: number, chained: boolean, busy: number) {
      if (over) return;
      if (!chained || last < 0 || document.hidden) {
        last = t;
        return;
      }
      const dt = t - last;
      last = t;
      if (warm > 0) {
        warm--;
        return;
      }
      // A hitch or two (a font, an image decode, another tab) isn't a slow computer: the 3rd one, or one long freeze, is
      if (dt > maxFrame && (++hitches >= 3 || dt > maxFrame * 4)) return end(false, `frame ${Math.round(dt)} ms (hitch ${hitches})`);
      total += dt;
      cost += busy;
      frames++;
      if (total < ms) return;
      const fps = (frames * 1000) / total;
      if (fps < minFps) end(false, "fps");
      else if (cost / frames > maxCost) end(false, "cost");
      else end(true, "ok");
    },
  };
}
