"use client";

import { ArchiveRestore, ArrowDown, ArrowUp, Pencil, Plus, Star } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { useCan } from "@/components/admin/admin-context";
import { PhotoUpload } from "@/components/admin/photo-upload";
import { ProductEditor } from "@/components/admin/product-editor";
import { Badge, Empty, Failed, inputStyle, Loading, PageHead, Segments, Select, Switch } from "@/components/admin/ui";
import { button, iconButton } from "@/components/ui/button";
import { adminApi, failure, notify, useResource } from "@/lib/admin/client";
import type { AdminCategory, AdminMenu, AdminProduct } from "@/lib/admin/types";
import { formatPrice } from "@/lib/pricing";

type Show = "all" | "no-photo" | "sold-out" | "featured" | "hidden" | "archived";

/** Sold out as customers see it. What they can't see isn't sold out. */
const soldOut = (p: AdminProduct) => p.status === "published" && !p.orderable;
const matches: Record<Show, (p: AdminProduct) => boolean> = {
  all: (p) => p.status !== "archived",
  "sold-out": soldOut,
  "no-photo": (p) => p.status !== "archived" && p.image === null,
  featured: (p) => p.status !== "archived" && p.featured,
  hidden: (p) => p.status === "hidden",
  archived: (p) => p.status === "archived",
};

export function priceOf(p: AdminProduct): string {
  if (p.price !== null) return formatPrice(p.price);
  const prices = p.variants.map((v) => v.price);
  if (prices.length === 0) return "No price";
  const [low, high] = [Math.min(...prices), Math.max(...prices)];
  return low === high ? formatPrice(low) : `${formatPrice(low)} to ${formatPrice(high)}`;
}

export function MenuManager({ show: initial }: { show: Show }) {
  const can = useCan();
  const manage = can("menu.manage");
  const { data, error, reload, set } = useResource<AdminMenu>("/menu");
  const [show, setShow] = useState<Show>(manage ? initial : "all");
  const [q, setQ] = useState("");
  const [category, setCategory] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [moving, setMoving] = useState(false);

  const products = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    return (data?.products ?? []).filter(
      (p) =>
        (category === "" || p.category === category) &&
        matches[show](p) &&
        words.every((w) => `${p.name} ${p.categoryName} ${p.description ?? ""}`.toLowerCase().includes(w)),
    );
  }, [data, q, category, show]);

  if (!data)
    return (
      <>
        <PageHead title="Products" />
        {error ? <Failed message={error} retry={reload} /> : <Loading />}
      </>
    );

  // A new, moved or restored item changes its place in the list, which the server knows.
  const replace = (next: AdminProduct) => {
    const old = data.products.find((p) => p.id === next.id);
    if (!old || old.category !== next.category || old.status === "archived") reload();
    set({ ...data, products: old ? data.products.map((p) => (p.id === next.id ? next : p)) : [...data.products, next] });
  };
  const count = (id: Show) => data.products.filter(matches[id]).length;
  const withoutPhoto = count("no-photo");
  const slugs = data.products.map((p) => p.id);
  const edited = data.products.find((p) => p.id === editing);
  const segment = (id: Show, label: string) => ({ id, label: `${label} (${count(id)})` });

  // Positions only mean something while the whole category is in view.
  const ordering = manage && category !== "" && show === "all" && q.trim() === "" && products.length > 1;
  const move = async (index: number, by: -1 | 1) => {
    const list = [...products];
    const [item] = list.splice(index, 1);
    if (!item) return;
    list.splice(index + by, 0, item);
    setMoving(true);
    const result = await adminApi<AdminMenu>("/products/order", {
      method: "PUT",
      body: { category, ids: list.map((p) => p.id) },
    });
    setMoving(false);
    if (!result.ok) {
      notify(failure(result), "bad");
      return reload();
    }
    set(result.data);
    notify(`${item.name} moved.`);
  };

  return (
    <>
      <PageHead title="Products">
        {can("orders.prepare") && !can("orders.amounts") && (
          <Link href="/admin/kitchen" className={button("outline", "sm")}>
            Back to the kitchen
          </Link>
        )}
        {manage && (
          <button type="button" onClick={() => setAdding(true)} className={button("primary", "sm")}>
            <Plus size={18} aria-hidden />
            Add product
          </button>
        )}
      </PageHead>
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <input
          type="search"
          aria-label="Search the menu"
          placeholder="Search the menu"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          className={`${inputStyle} w-full sm:w-64`}
        />
        <Select label="Category" value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="">All categories</option>
          {data.categories.map((c) => (
            <option key={c.slug} value={c.slug}>
              {c.name}
              {c.status !== "published" && ` (${c.status})`}
            </option>
          ))}
        </Select>
        <div className="max-w-full overflow-x-auto">
          <Segments<Show>
            label="Show"
            value={show}
            onChange={setShow}
            options={[
              segment("all", "All"),
              segment("sold-out", "Sold out"),
              ...(manage
                ? [
                    segment("featured", "Featured"),
                    segment("no-photo", "No photo"),
                    segment("hidden", "Hidden"),
                    segment("archived", "Archived"),
                  ]
                : []),
            ]}
          />
        </div>
      </div>

      {manage && show === "all" && (
        <p className="mb-5 max-w-[75ch] text-sm text-muted">
          {ordering
            ? "Use the arrows to set the order customers see."
            : "To change the order of items, choose a category and clear the search."}
        </p>
      )}
      {show === "archived" && (
        <p className="mb-5 max-w-[75ch] text-muted">
          Customers can&apos;t see these. Restoring one brings it back hidden, so you can check it first.
        </p>
      )}
      {show === "no-photo" && withoutPhoto > 0 && (
        <p className="mb-5 max-w-[75ch] text-muted">
          Use a real photo of the item. A cut-out on a transparent background, 1000 × 800 pixels, matches the photos
          already on the site. Smaller than 400 pixels on a side is refused.
        </p>
      )}

      {products.length === 0 ? (
        <Empty>
          {show === "no-photo" && withoutPhoto === 0 ? "Every item has a photo." : "No products match."}
        </Empty>
      ) : show === "no-photo" ? (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {products.map((p) => (
            <li key={p.id} className="rounded-md border border-border bg-surface p-4">
              <div className="mb-3 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="font-bold">{p.name}</h2>
                  <p className="text-sm text-muted">{p.categoryName}</p>
                </div>
                <Badge>No photo</Badge>
              </div>
              <PhotoUpload<AdminProduct>
                path={`/products/${p.id}/image`}
                slug={p.id}
                name={p.name}
                current={null}
                others={slugs}
                onSaved={replace}
              />
              <p className="mt-3 text-sm text-muted">
                Suggested file name: <span className="break-all text-foreground select-all">{p.id}.webp</span>
              </p>
            </li>
          ))}
        </ul>
      ) : (
        <ul className="divide-y divide-border rounded-md border border-border bg-surface">
          {products.map((p, i) => (
            <ProductRow
              key={p.id}
              product={p}
              category={data.categories.find((c) => c.slug === p.category)}
              manage={manage}
              onChange={replace}
              onEdit={() => setEditing(p.id)}
              move={
                ordering
                  ? { up: i > 0 && !moving, down: i < products.length - 1 && !moving, by: (by) => void move(i, by) }
                  : undefined
              }
            />
          ))}
        </ul>
      )}

      {edited && (
        <ProductEditor
          product={edited}
          categories={data.categories}
          slugs={slugs}
          onChange={replace}
          onClose={() => setEditing(null)}
        />
      )}
      {adding && (
        <ProductEditor
          product={null}
          category={data.categories.some((c) => c.slug === category && c.status !== "archived") ? category : ""}
          categories={data.categories}
          slugs={slugs}
          onChange={replace}
          onClose={() => setAdding(false)}
        />
      )}
    </>
  );
}

function ProductRow({
  product: p,
  category,
  manage,
  onChange,
  onEdit,
  move,
}: {
  product: AdminProduct;
  category?: AdminCategory;
  manage: boolean;
  onChange: (p: AdminProduct) => void;
  onEdit: () => void;
  /** Only while the list shows one whole category */
  move?: { up: boolean; down: boolean; by: (by: -1 | 1) => void };
}) {
  const [busy, setBusy] = useState(false);

  const send = async (path: string, body: object, done: string) => {
    setBusy(true);
    const result = await adminApi<AdminProduct>(`/products/${p.id}${path}`, { method: "PATCH", body });
    setBusy(false);
    if (!result.ok) return notify(failure(result), "bad");
    onChange(result.data);
    notify(done);
  };
  const toggle = (available: boolean, variant?: AdminProduct["variants"][number]) =>
    send(
      "/availability",
      { available, variantId: variant?.id },
      `${variant ? `${variant.name} ` : ""}${p.name} is ${available ? "available" : "sold out"}.`,
    );
  const archived = p.status === "archived";

  return (
    <li className="px-4 py-3">
      <div className="flex items-center gap-x-4 gap-y-1 max-sm:flex-wrap">
        {move && (
          <div className="-ml-2 flex">
            <button type="button" disabled={!move.up} onClick={() => move.by(-1)} aria-label={`Move ${p.name} up`} className={`${iconButton} disabled:opacity-30`}>
              <ArrowUp size={18} aria-hidden />
            </button>
            <button type="button" disabled={!move.down} onClick={() => move.by(1)} aria-label={`Move ${p.name} down`} className={`${iconButton} disabled:opacity-30`}>
              <ArrowDown size={18} aria-hidden />
            </button>
          </div>
        )}
        <div className={`relative aspect-5/4 w-16 shrink-0 overflow-hidden rounded-sm bg-background max-sm:hidden ${p.status === "published" ? "" : "opacity-60"}`}>
          {p.image && (
            // Small previews of our own files
            // eslint-disable-next-line @next/next/no-img-element
            <img src={p.image} alt="" loading="lazy" className="absolute inset-0 size-full object-contain" />
          )}
        </div>
        <div className={`min-w-0 flex-1 ${move ? "max-sm:order-first max-sm:basis-full" : ""}`}>
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="font-bold">{p.name}</span>
            {p.featured && <Star size={15} className="fill-primary text-primary sm:hidden" aria-label="Featured" />}
            {p.status === "hidden" && <Badge>Hidden</Badge>}
            {soldOut(p) && <Badge tone="bad">Sold out</Badge>}
            {manage && !archived && !p.image && <Badge>No photo</Badge>}
          </p>
          <p className="text-sm text-muted">
            {p.categoryName}, <span className="text-foreground tabular-nums">{priceOf(p)}</span>
          </p>
          {!archived && category && category.status !== "published" ? (
            <p className="text-sm text-muted">
              Customers can&apos;t see it because {category.name} is {category.status}.
            </p>
          ) : (
            soldOut(p) &&
            p.available &&
            p.type === "combo" && <p className="text-sm text-muted">Something it includes isn&apos;t available.</p>
          )}
        </div>
        {archived ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => void send("", { archived: false }, `${p.name} is restored, hidden for now.`)}
            aria-label={`Restore ${p.name}`}
            className={button("outline", "sm", "px-3")}
          >
            <ArchiveRestore size={16} aria-hidden />
            Restore
          </button>
        ) : (
          <div className="flex items-center gap-2 max-sm:ml-auto sm:gap-4">
            {manage && (
              <button
                type="button"
                aria-pressed={p.featured}
                aria-label={`Feature ${p.name}`}
                title={p.featured ? "Featured on the homepage" : "Feature on the homepage"}
                disabled={busy}
                onClick={() => void send("", { featured: !p.featured }, `${p.name} is ${p.featured ? "no longer featured" : "featured"}.`)}
                className={`${iconButton} max-sm:hidden`}
              >
                <Star size={18} className={p.featured ? "fill-primary text-primary" : "text-muted"} aria-hidden />
              </button>
            )}
            <Switch label={`${p.name} available`} checked={p.available} disabled={busy} onChange={(on) => void toggle(on)} />
            {manage && (
              <button type="button" onClick={onEdit} aria-label={`Edit ${p.name}`} className={button("outline", "sm", "px-3")}>
                <Pencil size={16} aria-hidden />
                <span className="max-sm:sr-only">Edit</span>
              </button>
            )}
          </div>
        )}
      </div>
      {!archived && p.variants.length > 1 && (
        <ul className={`mt-1 flex flex-wrap gap-x-6 ${move ? "sm:pl-42" : "sm:pl-20"}`}>
          {p.variants.map((v) => (
            <li key={v.id} className="flex items-center gap-1">
              <Switch
                label={`${v.name} ${p.name} available`}
                checked={v.available}
                disabled={busy || !p.available}
                onChange={(on) => void toggle(on, v)}
              />
              <span className={`text-sm ${v.available ? "" : "text-muted line-through"}`}>{v.name}</span>
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}
