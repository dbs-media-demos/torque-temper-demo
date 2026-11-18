import type { NextConfig } from "next";

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), browsing-topics=()" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
];

/** Same queries as PHONE_MQ and the `desk` variant: each device fetches its own fonts, as early as it can. */
const preloadFont = (file: string, media: string) => `</fonts/${file}.woff2>; rel=preload; as=font; type="font/woff2"; crossorigin=anonymous; media="${media}"`;
const PHONE = "(max-width: 767.98px), (hover: none), (pointer: coarse)";
const DESK = "(min-width: 768px) and (hover: hover) and (pointer: fine)";
const fontPreloads = [
  ...["archivo-phone", "hanken-phone"].map((f) => preloadFont(f, PHONE)),
  ...["desk/archivo-latin", "desk/hanken-latin", "desk/jetbrains-latin"].map((f) => preloadFont(f, DESK)),
].join(", ");

const nextConfig: NextConfig = {
  distDir: process.env.NEXT_DIST_DIR || ".next",
  poweredByHeader: false,
  images: {
    formats: ["image/avif", "image/webp"],
    qualities: [60, 75, 85],
    deviceSizes: [640, 828, 1080, 1280, 1600, 1920, 2560],
  },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      // Pages only
      { source: "/((?!_next|api|images|video|fonts).*)", headers: [{ key: "Link", value: fontPreloads }] },
      {
        source: "/(images|video|fonts)/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
    ];
  },
};

export default nextConfig;
