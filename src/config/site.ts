/**
 * Verified business information.
 * Source: page 8 of the approved Midnight Crave menu.
 * Hours, delivery zones and charges live in the database once confirmed.
 */

export interface SocialLink {
  label: string;
  href: string;
}

const address = {
  street: "Small Canal Road, near NADRA Office, Main Ferozpur Road",
  locality: "Kahna Nau",
  city: "Lahore",
  postalCode: "51300",
  countryCode: "PK",
};

export const site = {
  name: "GenZ Land Café",
  tagline: "Good food. Great vibes. Together.",
  description:
    "Order burgers, broast, pizza, wraps, pasta and shakes from GenZ Land Café in Kahna Nau, Lahore. Full menu and prices online.",
  url: (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/$/, ""),
  phone: { display: "0324 1783007", href: "tel:+923241783007", e164: "+923241783007" },
  address,
  directionsUrl: `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(
    `GenZ Land Cafe, ${address.street}, ${address.locality}, ${address.city}, Pakistan`,
  )}`,
  socials: [] as SocialLink[],
} as const;

export const mainNav = [
  { label: "Home", href: "/" },
  { label: "Menu", href: "/menu" },
  { label: "Deals", href: "/deals" },
  { label: "About", href: "/about" },
  { label: "Contact", href: "/contact" },
] as const;
