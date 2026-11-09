// Renders the 3D stills from the real scenes in the production build, so the first paint, the
// phones and the no-WebGL fallback all show the same frame the canvas fades in over.
//   npm run build && node scripts/capture-stills.mjs && npm run build
// Starts `next start` on a spare port itself and stops it when done. Playwright (and its Chromium)
// come from a neighbouring demo.
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const require = createRequire(path.join(root, "../universal-trades/package.json"));
const { chromium } = require("playwright");
const sharp = createRequire(path.join(root, "package.json"))("sharp");
const img = (f) => path.join(root, "public/images", f);

const PORT = 3977;
const ORIGIN = `http://127.0.0.1:${PORT}`;
const server = spawn(process.execPath, [path.join(root, "node_modules/next/dist/bin/next"), "start", "-p", String(PORT)], { cwd: root, stdio: "ignore" });
for (let i = 0; ; i++) {
  try {
    await fetch(`${ORIGIN}/robots.txt`);
    break;
  } catch {
    if (i > 100) throw new Error("next start did not come up");
    await new Promise((r) => setTimeout(r, 300));
  }
}

const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH ?? path.join(process.env.LOCALAPPDATA ?? "", "ms-playwright/chromium-1234/chrome-win64/chrome.exe"),
  args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"],
});

/** Opens `url` at a size, hides all but `keep`, waits for the canvas `sel` to be ready, screenshots. */
async function shoot({ url, width, height, keep, sel, transparent }) {
  const page = await browser.newPage({ viewport: { width, height } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto(ORIGIN + url, { waitUntil: "load" });
  await page.addStyleTag({
    content: `body * { visibility: hidden !important; animation: none !important; transition: none !important }
      ${keep} { visibility: visible !important; opacity: 1 !important; transform: none !important }
      ${transparent ? "html, body, body * { background: transparent !important }" : ""}`,
  });
  await page.waitForSelector(`${sel}[data-ready="true"]`, { timeout: 120000 });
  await page.waitForTimeout(800);
  const png = await page.screenshot({ omitBackground: !!transparent });
  if (errors.length) console.warn(url, errors.slice(0, 3));
  await page.close();
  return png;
}

// Hero, twice: the concept site's caliper with its name, and a plain one for previews (`-plain`).
for (const plain of [false, true]) {
  const q = plain ? "&plain=1" : "";
  const name = plain ? "-plain" : "";
  // the brake corner alone (transparent), at 16:9, for wider screens …
  const desk = await shoot({ url: `/?still=desktop${q}`, width: 2560, height: 1440, keep: ".hero-canvas", sel: ".hero-canvas", transparent: true });
  for (const w of [2560, 1920, 1280]) {
    await sharp(desk).resize(w).webp({ quality: 82, alphaQuality: 90, effort: 6 }).toFile(img(`hero-brake${name}-${w}.webp`));
  }
  // … and for phones, framed closer with the shop behind it, as one photo.
  const phone = await shoot({ url: `/?still=phone${q}`, width: 1125, height: 1032, keep: "[data-media], [data-media] *, .hero-canvas", sel: ".hero-canvas" });
  await sharp(phone).jpeg({ quality: 86, mozjpeg: true }).toFile(img(`hero-phone-brake${name}.jpg`));
}
console.log("hero stills done");

// "Inside your car": one still per system lit, rendered by the scene itself at 1280×720.
{
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.goto(`${ORIGIN}/?still=car`, { waitUntil: "load" });
  await page.waitForFunction(() => typeof window.__carStill === "function", null, { timeout: 120000 });
  for (const id of ["engine", "transmission", "brakes", "suspension", "ac", "electrical", "tires", "exhaust"]) {
    const url = await page.evaluate((id) => window.__carStill(id, 1280, 720), id);
    const png = Buffer.from(url.split(",")[1], "base64");
    for (const w of [1280, 720]) {
      await sharp(png).resize(w).webp({ quality: 80, alphaQuality: 85, effort: 6 }).toFile(img(`car/${id}-${w}.webp`));
    }
  }
  await page.close();
  console.log("car stills done");
}

await browser.close();
server.kill();
