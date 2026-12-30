"use client";

import { ArrowDown, ArrowUp, Pencil } from "lucide-react";
import { useState, type FormEvent } from "react";
import { PhotoUpload } from "@/components/admin/photo-upload";
import { Badge, Failed, Loading, PageHead, Switch } from "@/components/admin/ui";
import { TextField } from "@/components/checkout/field";
import { button, iconButton } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { adminApi, failure, notify, useResource } from "@/lib/admin/client";
import type { AdminCategory, AdminMenu } from "@/lib/admin/types";

export function CategoriesManager() {
  const { data, error, reload, set } = useResource<AdminMenu>("/menu");
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);

  if (!data)
    return (
      <>
        <PageHead title="Categories" />
        {error ? <Failed message={error} retry={reload} /> : <Loading />}
      </>
    );

  const send = async (path: string, method: "PATCH" | "PUT", body: object, done: string) => {
    setBusy(true);
    const result = await adminApi<AdminMenu>(path, { method, body });
    setBusy(false);
    if (!result.ok) {
      notify(failure(result), "bad");
      reload();
      return false;
    }
    set(result.data);
    notify(done);
    return true;
  };

  const list = data.categories;
  const move = (index: number, by: -1 | 1) => {
    const slugs = list.map((c) => c.slug);
    const [slug] = slugs.splice(index, 1);
    if (!slug) return;
    slugs.splice(index + by, 0, slug);
    void send("/categories/order", "PUT", { slugs }, `${list[index]?.name} moved.`);
  };
  const edited = list.find((c) => c.slug === editing);

  return (
    <>
      <PageHead title="Categories" />
      <p className="mb-5 max-w-[70ch] text-muted">
        Customers see categories in this order. Hiding one takes all its items off the website until you show it again.
      </p>
      <ol className="divide-y divide-border rounded-md border border-border bg-surface">
        {list.map((c, i) => (
          <li key={c.slug} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3">
            <div className="flex">
              <button type="button" disabled={busy || i === 0} onClick={() => move(i, -1)} aria-label={`Move ${c.name} up`} className={`${iconButton} disabled:opacity-30`}>
                <ArrowUp size={18} aria-hidden />
              </button>
              <button type="button" disabled={busy || i === list.length - 1} onClick={() => move(i, 1)} aria-label={`Move ${c.name} down`} className={`${iconButton} disabled:opacity-30`}>
                <ArrowDown size={18} aria-hidden />
              </button>
            </div>
            <div className="relative aspect-5/4 w-16 shrink-0 overflow-hidden rounded-sm bg-background max-sm:hidden">
              {/* A small preview of our own file */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={c.image} alt="" loading="lazy" className="absolute inset-0 size-full object-cover" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="flex flex-wrap items-center gap-2">
                <span className="font-bold">{c.name}</span>
                {!c.active && <Badge tone="bad">Hidden</Badge>}
              </p>
              <p className="text-sm text-muted">
                {c.products} {c.products === 1 ? "item" : "items"}
              </p>
            </div>
            <Switch
              label={`Show ${c.name}`}
              checked={c.active}
              disabled={busy}
              onChange={(active) => {
                if (!active && !window.confirm(`Hide ${c.name}? Its ${c.products} items leave the website.`)) return;
                void send(`/categories/${c.slug}`, "PATCH", { active }, `${c.name} is ${active ? "shown" : "hidden"}.`);
              }}
            />
            <button type="button" onClick={() => setEditing(c.slug)} aria-label={`Edit ${c.name}`} className={button("outline", "sm", "px-3")}>
              <Pencil size={16} aria-hidden />
              <span className="max-sm:sr-only">Edit</span>
            </button>
          </li>
        ))}
      </ol>
      {edited && (
        <CategoryEditor
          category={edited}
          busy={busy}
          onPhoto={set}
          onSave={(change) =>
            void send(`/categories/${edited.slug}`, "PATCH", change, "Category saved.").then((ok) => ok && setEditing(null))
          }
          onClose={() => setEditing(null)}
        />
      )}
    </>
  );
}

function CategoryEditor({
  category: c,
  busy,
  onPhoto,
  onSave,
  onClose,
}: {
  category: AdminCategory;
  busy: boolean;
  onPhoto: (menu: AdminMenu) => void;
  onSave: (change: { name: string; itemLabel: string }) => void;
  onClose: () => void;
}) {
  const [name, setName] = useState(c.name);
  const [itemLabel, setItemLabel] = useState(c.itemLabel);
  return (
    <Sheet title={c.name} side="full" onClose={onClose}>
      <form
        className="flex min-h-0 flex-1 flex-col"
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          onSave({ name, itemLabel });
        }}
      >
        <div className="flex-1 space-y-6 overflow-y-auto p-5">
          <PhotoUpload<AdminMenu>
            path={`/categories/${c.slug}/image`}
            slug={c.slug}
            name={c.name}
            current={c.image}
            onSaved={onPhoto}
          />
          <TextField id="category-name" label="Name" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />
          <div>
            <TextField
              id="category-label"
              label="One item is called"
              maxLength={40}
              value={itemLabel}
              onChange={(e) => setItemLabel(e.target.value)}
            />
            <p className="mt-2 text-sm text-muted">Shown beside item names in carts and on tickets.</p>
          </div>
        </div>
        <div className="pb-safe flex gap-2 border-t border-border px-5 pt-4">
          <button type="button" onClick={onClose} className={button("outline", "md", "flex-1")}>
            Cancel
          </button>
          <button type="submit" disabled={busy} className={button("primary", "md", "flex-1")}>
            {busy ? "Saving…" : "Save"}
          </button>
        </div>
      </form>
    </Sheet>
  );
}
