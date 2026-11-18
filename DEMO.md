# Torque & Temper Auto Works (Scale by Noon demo)

- Niche: Auto repair shop         (matches www.scalebynoon.com industry id: auto-repair)
- Market / city: US – Dallas, TX (East Dallas; Lakewood, Lake Highlands, Garland, Mesquite)
- Languages: en
- Live URL: https://torque-temper-demo.vercel.app
- Repo: https://github.com/dbs-media-demos/torque-temper-demo
- Folder: DBS Media Portfolio/Demo Websites/auto-repair
- Stack: Next.js 16.3.6, React 19.2.8, Tailwind v4, GSAP 3 (ScrollTrigger, SplitText), Lenis, three.js 0.187 (desktop only)
- Palette: #0E0F11 asphalt, #1B1D20 graphite, #8A8781 concrete, #EFECE6 chalk, #FF5B1F signal (+ #A8340A signal ink); heat-tint micro-accent #D9B25F → #B46A3C → #6B4C8A → #2F5D9B
- Fonts: Archivo (variable, width axis 62–125), Hanken Grotesk, JetBrains Mono
- Pages: 26 routes. Home, Services + 8 service pages, What's that noise? (symptom finder), Book, Contact, Fleet, About, Inside the shop (gallery), Reviews, Specials, FAQ, Areas + 4 area pages (Lakewood, Lake Highlands, Garland, Mesquite), Privacy, 404. Plus sitemap.xml, robots.txt, manifest, /api/og.
- Signature features:
  - 3D brake hero (desktop, three.js, built from primitives): a front brake corner with the wheel off, a cross-drilled vented disc with lathe-turned faces, the orange caliper lettered with the shop's name, worn pads, hub and studs, soft spot-light shadows over the shop at night. On arrival the disc spins down under the caliper with sparks and a glow that cools through the heat-tint colours; the pointer turns it. Scrolling "takes the photo": the corner comes apart, the camera pushes in on the 2 mm pad (live measurement labels), the frame shrinks into a viewfinder, the shutter fires and the "photo sent" text appears.
  - "Photos before any work": a customer text thread (photo, estimate, approve) that plays out as you scroll.
  - X-ray car (desktop, three.js, built from primitives): the sedan drawn as section lines over a fresnel shell, the eight systems inside as real lit metal with soft shadows. When the section comes up a scan draws it nose to tail and each system lights in turn; then drag to turn it, hover a marker or pick a chip and that system glows while the camera swings to it. "Watch for" symptoms, from-price and links in the panel.
  - "What's that noise?" scan-tool console: live waveform per symptom, typed diagnosis, likely-cause bars, typical price/time, one-tap "Book this diagnosis" (pre-fills booking).
  - Work-order booking: 5 steps (vehicle → services → drop-off → date/time → details), torque-gauge progress, live ticket, "Booked" stamp.
  - Also: odometer counters, variable-width stretching headlines, garage-door page transitions, cursor-follow service rows, pinned "day in the bays" film strip, before/after rotor slider, live "Open now" badge, East Dallas area map.
- Lighthouse (mobile, home): P 79 / A 100 / BP 100 / SEO 69*
  - Mobile inner: /services/brakes 84, /book 88 (A/BP 100). Desktop: 99 / 100 / 100 / 69*.
  - *SEO is 69 only because the demo is intentionally noindexed (robots meta + robots.txt). With `NEXT_PUBLIC_NOINDEX=false` the only failing audit goes away.
  - Real paint on a warm cache is ~0.3 s; the mobile score is held back by simulated latency and hydration of the animation layer.

## Two homepages: `/` and `/v2` (18 Nov 2026)
- `/` is the full homepage with the 3D brake hero and the 3D X-ray car. `/v2` (and `/for/<token>/v2` for previews) is the same page with no 3D at all: `HomeContent` takes `hero="3d" | "flat"`, so every section below the hero is shared and a change lands in both. `/v2` is canonical to `/`.
- The /v2 hero (`components/home/HeroDisc.tsx`, `components/fx/disc2d/BrakeDisc.ts`, canvas 2D): a cross-drilled, slotted brake disc face on, with the orange caliper lettered with the shop's (or the lead's) name. On arrival it spins down from a road test throwing sparks off the pads, the friction ring glows and cools through the temper colours (straw, bronze, violet, blue) while a gauge counts the rotor temperature down (°F, °C for Serbian previews), then the pads and rotor get measured. The pointer turns it a little; scrolling pushes in on the caliper and takes the photo, as on `/`. The disc is placed right of where the headline really ends. Reduced motion: the cooled, measured disc, drawn once.
- The X-ray car on /v2 is its stills (the same ones phones get). Zero bytes of three.js on /v2 at any width (checked on the production build). Phones and tablets get exactly what `/` gives them.

## Phones (below 768 px or touch)
- Decided 7 Nov 2026: simple and fast on phones, desktop untouched at 1024 px and up. Everything is the same DOM with `phone:` / `max-md:` classes; `PHONE_MQ` in `lib/gsap.ts` and the `phone` variant in `globals.css` are the same query.
- Section order changes with CSS `order` only: hero, services, symptom finder, proof, reviews, prices, photos, car, map, lounge, FAQ, call to action.
- GSAP is a separate chunk that phones never load (`useDeskFx`); Lenis is desktop only.
- three.js only loads through `lib/three-gate.ts`: after load, on a 1024 px+ screen with a mouse, no reduced motion, no Save-Data, the `import()` runs inside that check. Phones, tablets and the rest get stills rendered from the same scenes and zero bytes of three.js (checked on the production build at 375 px). Stills: `npm run build && node scripts/capture-stills.mjs && npm run build` (it starts and stops `next start` itself; Playwright comes from `../universal-trades`). Previews use the `-plain` hero stills, since the live caliper paints the lead's own name.
- Homepage sections below the first two phone screens use `content-visibility: auto` with held heights (globals.css, measured at 320/375/390/414/430 px). After changing copy or layout on the homepage, re-measure them: a jump down the page should land within a pixel.
- Fonts are self-hosted and preloaded per device by the `Link` header in `next.config.ts`. Desktop: `public/fonts/desk/`, unchanged. Phones: `public/fonts/*-phone.woff2`, Archivo (800, width 62-100) and Hanken Grotesk (400-700) subset to Latin + Serbian; labels use the system mono. To rebuild them, subset the Google Fonts masters first, then limit the axes with fontTools.
- Motion: tap feedback, one fade-and-rise per section (`PhoneRise`), swipe rails, the two tools, and the rating needle sweep as the one niche touch.
- The concept pill sits in the page under the header on phones; page heroes leave that strip free.

## Notes
- Fictional business: 6120 Anvil Row, Dallas, TX 75218 (invented street), phone (214) 555-0147, hello@torqueandtemper.com. Name checked against Dallas businesses.
- Forms validate and show success states but send nothing.
- "Concept site by Scale by Noon ↗" pill (dismissible) + footer credit.
- Texas inspection copy reflects the 2025 change (no safety inspection for most passenger cars; Dallas County emissions test still required). The $18.50 emissions fee should be double-checked before reuse for a real client.
- Photos: Unsplash; video/frames: Pexels (cottonbro studio). Full list in `public/images/SOURCES.md`.
- Vercel project `torque-temper-demo` (team Dimitrije's projects). `vercel.json` pins the Next.js framework preset.

## Portfolio copy
EN title: Torque & Temper Auto Works
EN one-liner (≤ 120 chars): An East Dallas auto shop site that texts you photos before any work, with a symptom finder and 60-second booking.
EN summary (2–3 sentences): A concept site for an honest, family-owned auto repair shop in East Dallas. A cinematic workshop hero, an X-ray car diagram and a "What's that noise?" symptom finder turn a stressed driver's warning light into a booked appointment. Upfront prices, local area pages and full AutoRepair SEO make it the obvious choice in the city.
SR title: Torque & Temper Auto Works
SR one-liner: Sajt auto servisa iz Dalasa: fotografije kvara pre svakog posla, pretraga simptoma i zakazivanje za 60 sekundi.
SR summary: Koncept sajt za porodični auto servis u istočnom Dalasu. Filmski hero iz radionice, „rendgenski" prikaz automobila i alat „Šta je to lupanje?" pretvaraju upaljenu lampicu na tabli u zakazan termin. Jasne cene, stranice za kvartove i kompletan lokalni SEO čine ga očiglednim izborom u gradu.

## Screenshots
handoff/desktop-home.png, handoff/desktop-feature.png, handoff/mobile-home.png, handoff/scroll.mp4
