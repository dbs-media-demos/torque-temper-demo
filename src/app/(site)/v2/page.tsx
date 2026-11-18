import { JsonLd } from "@/components/seo/JsonLd";
import { HomeContent } from "@/components/home/HomeContent";
import { buildMetadata } from "@/lib/seo";
import { graph, webPageSchema } from "@/lib/schema";
import { site } from "@/lib/site";

/**
 * The homepage without 3D: the same sections, words and photos as `/`, with a canvas 2D brake disc
 * for a hero and the X-ray car as its stills. For a slow laptop, or a lead who'd rather not have 3D.
 * Canonical to `/`, since it's the same page.
 */
const title = `${site.name} | Honest Auto Repair in East Dallas, TX`;
const description =
  "Family-owned, ASE-certified auto repair in East Dallas since 2009. Photos before any work, upfront prices, 24-month/24,000-mile warranty. Serving Lakewood, Lake Highlands, Garland and Mesquite.";

export const metadata = buildMetadata({ title, description, path: "/", absoluteTitle: true, eyebrow: "East Dallas · since 2009" });

export default function HomePageV2() {
  return (
    <HomeContent hero="flat">
      <JsonLd data={graph(webPageSchema({ path: "/", name: title, description, image: "/images/hero-poster.jpg" }))} />
    </HomeContent>
  );
}
