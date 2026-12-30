import type { MetadataRoute } from "next";
import { site } from "@/config/site";
import { getCatalog } from "@/server/menu";

export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const { categories, activeDeals } = await getCatalog();
  const paths = [
    "",
    "/menu",
    ...categories.map((c) => `/menu/${c.slug}`),
    ...(activeDeals.length > 0 ? ["/deals"] : []),
    "/about",
    "/contact",
    "/privacy-policy",
    "/terms",
  ];
  return paths.map((path) => ({ url: `${site.url}${path}` }));
}
