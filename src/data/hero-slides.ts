import type { StaticImageData } from "next/image";
import type { CategorySlug } from "@/lib/types";
import broast from "@/assets/hero/broast.webp";
import burger from "@/assets/hero/burger.webp";
import drinks from "@/assets/hero/drinks.webp";
import pizza from "@/assets/hero/pizza.webp";

export interface HeroSlide {
  id: string;
  /** Short name for the slide navigation */
  label: string;
  /** Headline lines. The last one is set in yellow. */
  headline: string[];
  image: StaticImageData;
  alt: string;
  href: string;
  /** Categories the "from" price is worked out over */
  categories: CategorySlug[];
  linkLabel: string;
  /** Background light behind the product */
  glow: string;
}

export const heroSlides: HeroSlide[] = [
  {
    id: "burgers",
    label: "Burgers",
    headline: ["Good food.", "Great vibes.", "Together."],
    image: burger,
    alt: "Crispy chicken burger with lettuce and sauce in a sesame bun",
    href: "/menu/burgers",
    categories: ["burgers"],
    linkLabel: "Burgers",
    glow: "rgb(254 196 11 / 0.17)",
  },
  {
    id: "pizzas",
    label: "Pizzas",
    headline: ["One slice.", "Never enough."],
    image: pizza,
    alt: "Cheese-stuffed crust pizza with a slice being lifted away",
    href: "/menu/premium-pizzas",
    categories: ["premium-pizzas"],
    linkLabel: "Premium pizzas",
    glow: "rgb(255 214 90 / 0.14)",
  },
  {
    id: "broast",
    label: "Broast",
    headline: ["Hear that", "crunch?"],
    image: broast,
    alt: "Two pieces of golden, crisp chicken broast",
    href: "/menu/broast",
    categories: ["broast"],
    linkLabel: "Broast",
    glow: "rgb(254 196 11 / 0.2)",
  },
  {
    id: "drinks",
    label: "Drinks",
    headline: ["Brain freeze.", "Worth it."],
    image: drinks,
    alt: "Blue lime chiller, strawberry shake and cookies and cream shake",
    href: "/menu#chillers",
    categories: ["chillers", "ice-shakes"],
    linkLabel: "Chillers and shakes",
    glow: "rgb(247 244 236 / 0.11)",
  },
];
