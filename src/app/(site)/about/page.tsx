import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import wrapsSandos from "@/assets/food/wraps-sandos.webp";
import { button } from "@/components/ui/button";
import { site } from "@/config/site";
import { pageMetadata } from "@/lib/metadata";
import { getCatalog } from "@/server/menu";

export const metadata: Metadata = pageMetadata({
  title: "About",
  description:
    "GenZ Land Café is a café in Kahna Nau, Lahore serving burgers, broast, pizza, pasta, chillers and shakes.",
  path: "/about",
});

export default async function AboutPage() {
  const { categories, products } = await getCatalog();
  return (
    <>
      <div className="wrap pt-10 lg:pt-16">
        <h1 className="display-hero">
          Good food.
          <br />
          <span className="text-primary">Good company.</span>
        </h1>
      </div>
      <Image
        src={wrapsSandos}
        alt="Toasted chicken wraps and sandos on dark slate"
        preload
        placeholder="blur"
        sizes="100vw"
        className="mt-6 h-auto w-full lg:max-h-[42rem] lg:object-cover"
      />
      <div className="wrap grid gap-8 py-14 lg:grid-cols-2 lg:gap-20 lg:py-20">
        <p className="font-display text-3xl leading-tight font-bold lg:text-4xl">
          {site.name} is on Small Canal Road in Kahna Nau, Lahore. The menu runs to{" "}
          {products.filter((p) => p.type !== "combo").length} items across {categories.length} categories, so the whole table can
          order something different.
        </p>
        <div className="space-y-5 text-lg text-muted">
          <p>
            Bihari rolls and nuggets to start. Burgers, wraps, sandos, pasta and broast. Fifteen
            pizzas in three sizes. Chillers and ice shakes to finish.
          </p>
          <div className="flex flex-wrap gap-3 pt-2">
            <Link href="/menu" className={button("primary", "lg")}>
              See the menu
            </Link>
            <Link href="/contact" className={button("outline", "lg")}>
              Find the café
            </Link>
          </div>
        </div>
      </div>
    </>
  );
}
