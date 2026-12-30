import { site } from "@/config/site";
import type { Catalog } from "@/lib/catalog";
import { dayNames } from "@/lib/hours";
import type { Category, OrderingInfo, Product } from "@/lib/types";

const restaurantId = `${site.url}/#restaurant`;

const clock = (minutes: number) =>
  `${String(Math.floor(minutes / 60) % 24).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;

/** Built only from verified details. Hours and profiles appear once confirmed. */
export function restaurantSchema({ hours }: OrderingInfo) {
  return {
    "@context": "https://schema.org",
    "@type": "Restaurant",
    "@id": restaurantId,
    name: site.name,
    url: site.url,
    image: `${site.url}/og.jpg`,
    telephone: site.phone.e164,
    currenciesAccepted: "PKR",
    hasMenu: `${site.url}/menu`,
    address: {
      "@type": "PostalAddress",
      streetAddress: site.address.street,
      addressLocality: `${site.address.locality}, ${site.address.city}`,
      postalCode: site.address.postalCode,
      addressCountry: site.address.countryCode,
    },
    ...(hours.length > 0 && {
      openingHoursSpecification: hours.map((h) => ({
        "@type": "OpeningHoursSpecification",
        dayOfWeek: dayNames[h.day],
        opens: clock(h.opensAt),
        closes: clock(h.closesAt),
      })),
    }),
    ...(site.socials.length > 0 && { sameAs: site.socials.map((s) => s.href) }),
  };
}

function menuItem(product: Product) {
  const offer = (paisa: number, name?: string) => ({
    "@type": "Offer",
    price: paisa / 100,
    priceCurrency: "PKR",
    ...(name && { name }),
  });
  return {
    "@type": "MenuItem",
    name: product.name,
    ...(product.description && { description: product.description }),
    offers:
      product.variants.length > 0
        ? product.variants.map((v) => offer(v.price, [v.name, v.detail].filter(Boolean).join(" ")))
        : offer(product.basePrice),
  };
}

export function menuSchema(catalog: Catalog, only?: Category) {
  const sections = only ? [only] : catalog.categories;
  return {
    "@context": "https://schema.org",
    "@type": "Menu",
    name: only ? `${only.name} at ${site.name}` : `${site.name} menu`,
    url: only ? `${site.url}/menu/${only.slug}` : `${site.url}/menu`,
    hasMenuSection: sections.map((category) => ({
      "@type": "MenuSection",
      name: category.name,
      hasMenuItem: catalog.getProductsByCategory(category.slug).map(menuItem),
    })),
  };
}
