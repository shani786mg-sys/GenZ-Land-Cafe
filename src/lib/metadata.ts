import type { Metadata } from "next";
import { site } from "@/config/site";

interface PageMeta {
  title: string;
  description: string;
  path: string;
  /** Keeps cart, checkout and not-yet-live pages out of search results */
  index?: boolean;
}

export function pageMetadata({ title, description, path, index = true }: PageMeta): Metadata {
  return {
    title,
    description,
    alternates: { canonical: path },
    robots: index ? undefined : { index: false, follow: true },
    openGraph: {
      type: "website",
      siteName: site.name,
      locale: "en_PK",
      title: `${title} | ${site.name}`,
      description,
      url: path,
      images: [{ url: "/og.jpg", width: 1200, height: 630, alt: site.name }],
    },
    twitter: { card: "summary_large_image" },
  };
}
