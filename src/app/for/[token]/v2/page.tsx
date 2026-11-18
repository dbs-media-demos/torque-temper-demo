import { notFound } from "next/navigation";
import { HomeContent } from "@/components/home/HomeContent";
import { previewBiz } from "@/lib/preview";

export { generateMetadata } from "../page";

// Always the CRM's current data, as /for/<token>
export const dynamic = "force-dynamic";

type Props = { params: Promise<{ token: string }> };

/** The personalised preview of the homepage without 3D (/v2): the lead's business, as /for/<token> shows it. */
export default async function PreviewPageV2({ params }: Props) {
  const biz = await previewBiz((await params).token);
  if (!biz) notFound();
  return <HomeContent biz={biz} hero="flat" />;
}
