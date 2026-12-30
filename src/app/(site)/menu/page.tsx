import type { Metadata } from "next";
import { MenuBrowser } from "@/components/menu/menu-browser";
import { JsonLd } from "@/components/ui/json-ld";
import { pageMetadata } from "@/lib/metadata";
import { menuSchema } from "@/lib/structured-data";
import { getCatalog } from "@/server/menu";

export const metadata: Metadata = pageMetadata({
  title: "Menu and prices",
  description:
    "The full GenZ Land Café menu with prices in PKR: starters, burgers, wraps, sandos, pasta, broast, pizzas, chillers and ice shakes.",
  path: "/menu",
});

export default async function MenuPage() {
  return (
    <>
      <JsonLd data={menuSchema(await getCatalog())} />
      <MenuBrowser title="The menu" />
    </>
  );
}
