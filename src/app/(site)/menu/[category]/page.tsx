import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { MenuBrowser } from "@/components/menu/menu-browser";
import { JsonLd } from "@/components/ui/json-ld";
import { site } from "@/config/site";
import { pageMetadata } from "@/lib/metadata";
import { formatPrice } from "@/lib/pricing";
import { menuSchema } from "@/lib/structured-data";
import { getCatalog } from "@/server/menu";

export async function generateStaticParams() {
  const { categories } = await getCatalog();
  return categories.map((c) => ({ category: c.slug }));
}

type Props = { params: Promise<{ category: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { getCategory, getProductsByCategory } = await getCatalog();
  const category = getCategory((await params).category);
  if (!category) return {};
  const items = getProductsByCategory(category.slug);
  if (items.length === 0) return { title: category.name };
  const from = formatPrice(Math.min(...items.map((p) => p.basePrice)));
  const names = items.slice(0, 4).map((p) => p.name);
  return pageMetadata({
    title: `${category.name} in Kahna Nau, Lahore`,
    description: `${category.name} at ${site.name} from ${from}: ${names.join(", ")}${items.length > 4 ? " and more" : ""}.`,
    path: `/menu/${category.slug}`,
  });
}

export default async function CategoryPage({ params }: Props) {
  const catalog = await getCatalog();
  const category = catalog.getCategory((await params).category);
  if (!category) notFound();

  return (
    <>
      <JsonLd data={menuSchema(catalog, category)} />
      <MenuBrowser key={category.slug} title={category.name} category={category.slug} />
    </>
  );
}
