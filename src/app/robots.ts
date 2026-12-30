import type { MetadataRoute } from "next";
import { site } from "@/config/site";

/** Cart, checkout and account pages use noindex, which crawlers must be able to read. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/" },
    sitemap: `${site.url}/sitemap.xml`,
  };
}
