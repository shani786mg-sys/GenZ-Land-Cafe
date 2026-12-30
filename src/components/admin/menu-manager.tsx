"use client";

import { Pencil, Star } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { useCan } from "@/components/admin/admin-context";
import { PhotoUpload } from "@/components/admin/photo-upload";
import { ProductEditor } from "@/components/admin/product-editor";
import { Badge, Empty, Failed, inputStyle, Loading, PageHead, Segments, Select, Switch } from "@/components/admin/ui";
import { button } from "@/components/ui/button";
import { adminApi, failure, notify, useResource } from "@/lib/admin/client";
import type { AdminMenu, AdminProduct } from "@/lib/admin/types";
import { formatPrice } from "@/lib/pricing";

type Show = "all" | "no-photo" | "sold-out" | "featured";

export function priceOf(p: AdminProduct): string {
  if (p.price !== null) return formatPrice(p.price);
  const prices = p.variants.map((v) => v.price);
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

  const products = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    return (data?.products ?? []).filter(
      (p) =>
        (category === "" || p.category === category) &&
        (show === "all" ||
          (show === "no-photo" && p.image === null) ||
          (show === "sold-out" && !p.orderable) ||
          (show === "featured" && p.featured)) &&
        words.every((w) => `${p.name} ${p.categoryName} ${p.description ?? ""}`.toLowerCase().includes(w)),
    );
  }, [data, q, category, show]);

  if (!data)
    return (
      <>
        <PageHead title="Menu" />
        {error ? <Failed message={error} retry={reload} /> : <Loading />}
      </>
    );

  const replace = (next: AdminProduct) =>
    set({ ...data, products: data.products.map((p) => (p.id === next.id ? next : p)) });
  const count = (test: (p: AdminProduct) => boolean) => data.products.filter(test).length;
  const withoutPhoto = count((p) => p.image === null);
  const slugs = data.products.map((p) => p.id);
  const edited = data.products.find((p) => p.id === editing);

  return (
    <>
      <PageHead title="Menu">
        {can("orders.prepare") && !can("orders.amounts") && (
          <Link href="/admin/kitchen" className={button("outline", "sm")}>
            Back to the kitchen
          </Link>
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
            </option>
          ))}
        </Select>
        <div className="max-w-full overflow-x-auto">
          <Segments<Show>
            label="Show"
            value={show}
            onChange={setShow}
            options={[
              { id: "all", label: `All (${data.products.length})` },
              { id: "sold-out", label: `Sold out (${count((p) => !p.orderable)})` },
              ...(manage
                ? [
                    { id: "no-photo" as const, label: `No photo (${withoutPhoto})` },
                    { id: "featured" as const, label: `Featured (${count((p) => p.featured)})` },
                  ]
                : []),
            ]}
          />
        </div>
      </div>

      {show === "no-photo" && withoutPhoto > 0 && (
        <p className="mb-5 max-w-[75ch] text-muted">
          Use a real photo of the item. A cut-out on a transparent background, 1000 × 800 pixels, matches the photos
          already on the site. Smaller than 400 pixels on a side is refused.
        </p>
      )}

      {products.length === 0 ? (
        <Empty>
          {show === "no-photo" && withoutPhoto === 0 ? "Every item has a photo." : "Nothing on the menu matches."}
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
          {products.map((p) => (
            <ProductRow key={p.id} product={p} manage={manage} onChange={replace} onEdit={() => setEditing(p.id)} />
          ))}
        </ul>
      )}

      {edited && (
        <ProductEditor product={edited} slugs={slugs} onChange={replace} onClose={() => setEditing(null)} />
      )}
    </>
  );
}

function ProductRow({
  product: p,
  manage,
  onChange,
  onEdit,
}: {
  product: AdminProduct;
  manage: boolean;
  onChange: (p: AdminProduct) => void;
  onEdit: () => void;
}) {
  const [busy, setBusy] = useState(false);

  const toggle = async (available: boolean, variant?: AdminProduct["variants"][number]) => {
    setBusy(true);
    const result = await adminApi<{ available: boolean }>(`/products/${p.id}/availability`, {
      method: "PATCH",
      body: { available, variantId: variant?.id },
    });
    setBusy(false);
    if (!result.ok) return notify(failure(result), "bad");
    onChange({
      ...p,
      available: variant ? p.available : available,
      variants: p.variants.map((v) => (v.id === variant?.id ? { ...v, available } : v)),
      orderable: result.data.available,
    });
    notify(`${variant ? `${variant.name} ` : ""}${p.name} is ${available ? "available" : "sold out"}.`);
  };

  return (
    <li className="px-4 py-3">
      <div className="flex items-center gap-4">
        <div className="relative aspect-5/4 w-16 shrink-0 overflow-hidden rounded-sm bg-background max-sm:hidden">
          {p.image && (
            // Small previews of our own files
            // eslint-disable-next-line @next/next/no-img-element
            <img src={p.image} alt="" loading="lazy" className="absolute inset-0 size-full object-contain" />
          )}
        </div>
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="font-bold">{p.name}</span>
            {p.featured && <Star size={15} className="fill-primary text-primary" aria-label="Featured" />}
            {!p.orderable && <Badge tone="bad">Sold out</Badge>}
            {manage && !p.image && <Badge>No photo</Badge>}
          </p>
          <p className="text-sm text-muted">
            {p.categoryName}, <span className="text-foreground tabular-nums">{priceOf(p)}</span>
          </p>
          {p.available && !p.orderable && p.variants.every((v) => v.available) && (
            <p className="text-sm text-muted">Something it includes, or its category, isn&apos;t available.</p>
          )}
        </div>
        <Switch label={`${p.name} available`} checked={p.available} disabled={busy} onChange={(on) => void toggle(on)} />
        {manage && (
          <button type="button" onClick={onEdit} aria-label={`Edit ${p.name}`} className={button("outline", "sm", "px-3")}>
            <Pencil size={16} aria-hidden />
            <span className="max-sm:sr-only">Edit</span>
          </button>
        )}
      </div>
      {p.variants.length > 1 && (
        <ul className="mt-1 flex flex-wrap gap-x-6 sm:pl-20">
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
