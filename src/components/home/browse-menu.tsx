import { Search } from "lucide-react";
import Form from "next/form";
import Link from "next/link";
import { button } from "@/components/ui/button";
import { getCatalog } from "@/server/menu";

export async function BrowseMenu() {
  const { products } = await getCatalog();
  return (
    <section aria-labelledby="browse-title" className="border-y border-border bg-surface">
      <div className="wrap reveal grid gap-5 py-8 lg:grid-cols-[auto_1fr_auto] lg:items-center lg:gap-10 lg:py-10">
        <h2 id="browse-title" className="display-heading">
          Browse all {products.filter((p) => p.type !== "combo").length} items
        </h2>
        <Form action="/menu" role="search" className="flex gap-2">
          <div className="relative flex-1">
            <Search
              size={20}
              aria-hidden
              className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-muted"
            />
            <label htmlFor="home-search" className="sr-only">
              Search the menu
            </label>
            <input
              id="home-search"
              name="q"
              type="text"
              enterKeyHint="search"
              autoComplete="off"
              placeholder="Wings, pizza, shake"
              className="block min-h-13 w-full rounded-sm border border-control bg-background pr-4 pl-12 text-base placeholder:text-muted"
            />
          </div>
          <button type="submit" className={button("outline", "md", "min-h-13")}>
            Search
          </button>
        </Form>
        <Link href="/menu" className={button("primary", "md", "min-h-13")}>
          Open full menu
        </Link>
      </div>
    </section>
  );
}
