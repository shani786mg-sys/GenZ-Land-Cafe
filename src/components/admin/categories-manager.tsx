"use client";

import { Archive, ArchiveRestore, ArrowDown, ArrowUp, Pencil, Plus } from "lucide-react";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { PhotoUpload } from "@/components/admin/photo-upload";
import { Badge, Empty, Failed, inputStyle, Loading, PageHead, Segments, Switch } from "@/components/admin/ui";
import { TextField } from "@/components/checkout/field";
import { button, iconButton } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { adminApi, failure, notify, useResource } from "@/lib/admin/client";
import type { AdminCategory, AdminMenu } from "@/lib/admin/types";

type Show = "all" | "published" | "hidden" | "archived";
const matches = (show: Show, c: AdminCategory) => (show === "all" ? c.status !== "archived" : c.status === show);
const items = (n: number) => `${n} ${n === 1 ? "item" : "items"}`;

export function CategoriesManager() {
  const { data, error, reload, set } = useResource<AdminMenu>("/menu");
  const [busy, setBusy] = useState(false);
  const [q, setQ] = useState("");
  const [show, setShow] = useState<Show>("all");
  const [editing, setEditing] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);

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

  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const list = data.categories.filter(
    (c) => matches(show, c) && words.every((w) => `${c.name} ${c.itemLabel}`.toLowerCase().includes(w)),
  );
  const segment = (id: Show, label: string) => ({
    id,
    label: `${label} (${data.categories.filter((c) => matches(id, c)).length})`,
  });
  // Positions only mean something while every category is in view.
  const ordering = show === "all" && words.length === 0;
  const move = (index: number, by: -1 | 1) => {
    const slugs = list.map((c) => c.slug);
    const [slug] = slugs.splice(index, 1);
    if (!slug) return;
    slugs.splice(index + by, 0, slug);
    void send("/categories/order", "PUT", { slugs }, `${list[index]?.name} moved.`);
  };
  const edited = data.categories.find((c) => c.slug === editing);

  return (
    <>
      <PageHead title="Categories">
        <button type="button" onClick={() => setAdding(true)} className={button("primary", "sm")}>
          <Plus size={18} aria-hidden />
          Add category
        </button>
      </PageHead>
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <input
          type="search"
          aria-label="Search categories"
          placeholder="Search categories"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          className={`${inputStyle} w-full sm:w-64`}
        />
        <div className="max-w-full overflow-x-auto">
          <Segments<Show>
            label="Show"
            value={show}
            onChange={setShow}
            options={[
              segment("all", "All"),
              segment("published", "Published"),
              segment("hidden", "Hidden"),
              segment("archived", "Archived"),
            ]}
          />
        </div>
      </div>
      <p className="mb-5 max-w-[70ch] text-sm text-muted">
        {show === "archived"
          ? "Customers can't see these or their items. Restoring one brings it back hidden, so you can check it first."
          : ordering
            ? "Customers see categories in this order. Hiding one takes all its items off the website until you show it again. A category with no published items isn't shown."
            : "To change the order, choose All and clear the search."}
      </p>
      {list.length === 0 ? (
        <Empty>{show === "archived" && words.length === 0 ? "Nothing is archived." : "No categories match."}</Empty>
      ) : (
        <ol className="divide-y divide-border rounded-md border border-border bg-surface">
          {list.map((c, i) => (
            <li key={c.slug} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3">
              {ordering && (
                <div className="flex">
                  <button type="button" disabled={busy || i === 0} onClick={() => move(i, -1)} aria-label={`Move ${c.name} up`} className={`${iconButton} disabled:opacity-30`}>
                    <ArrowUp size={18} aria-hidden />
                  </button>
                  <button type="button" disabled={busy || i === list.length - 1} onClick={() => move(i, 1)} aria-label={`Move ${c.name} down`} className={`${iconButton} disabled:opacity-30`}>
                    <ArrowDown size={18} aria-hidden />
                  </button>
                </div>
              )}
              <div className={`relative aspect-5/4 w-16 shrink-0 overflow-hidden rounded-sm bg-background max-sm:hidden ${c.status === "published" ? "" : "opacity-60"}`}>
                {c.image && (
                  // A small preview of our own file
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={c.image} alt="" loading="lazy" className="absolute inset-0 size-full object-contain" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-2">
                  <span className="font-bold">{c.name}</span>
                  {c.status === "hidden" && <Badge tone="bad">Hidden</Badge>}
                  {c.status !== "archived" && !c.image && <Badge>No photo</Badge>}
                </p>
                <p className="text-sm text-muted">{items(c.products)}</p>
              </div>
              {c.status === "archived" ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void send(`/categories/${c.slug}`, "PATCH", { archived: false }, `${c.name} is restored, hidden for now.`)}
                  aria-label={`Restore ${c.name}`}
                  className={button("outline", "sm", "px-3")}
                >
                  <ArchiveRestore size={16} aria-hidden />
                  Restore
                </button>
              ) : (
                <>
                  <Switch
                    label={`Show ${c.name}`}
                    checked={c.status === "published"}
                    disabled={busy}
                    onChange={(active) => {
                      if (!active && !window.confirm(`Hide ${c.name}? Its ${items(c.products)} will leave the website.`)) return;
                      void send(`/categories/${c.slug}`, "PATCH", { active }, `${c.name} is ${active ? "shown" : "hidden"}.`);
                    }}
                  />
                  <button type="button" onClick={() => setEditing(c.slug)} aria-label={`Edit ${c.name}`} className={button("outline", "sm", "px-3")}>
                    <Pencil size={16} aria-hidden />
                    <span className="max-sm:sr-only">Edit</span>
                  </button>
                </>
              )}
            </li>
          ))}
        </ol>
      )}
      <p className="mt-5 text-sm text-muted">
        To order the items inside a category, open{" "}
        <Link href="/admin/menu" className="font-semibold text-primary underline-offset-4 hover:underline">
          Products
        </Link>{" "}
        and choose the category there.
      </p>
      {(edited || adding) && (
        <CategoryEditor
          key={edited?.slug ?? "new"}
          category={edited ?? null}
          onMenu={set}
          onAdded={reload}
          onClose={() => {
            setEditing(null);
            setAdding(false);
          }}
        />
      )}
    </>
  );
}

/** Adds a category (`category` is null) or edits one. */
function CategoryEditor({
  category: c,
  onMenu,
  onAdded,
  onClose,
}: {
  category: AdminCategory | null;
  onMenu: (menu: AdminMenu) => void;
  onAdded: () => void;
  onClose: () => void;
}) {
  const [name, setName] = useState(c?.name ?? "");
  const [itemLabel, setItemLabel] = useState(c?.itemLabel ?? "");
  const [photo, setPhoto] = useState<Blob | null>(null);
  const [shown, setShown] = useState(true);
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const dirty = name.trim() !== (c?.name ?? "") || itemLabel.trim() !== (c?.itemLabel ?? "") || photo !== null;

  const close = () => {
    if (busy) return;
    if (dirty && !window.confirm("Close without saving your changes?")) return;
    onClose();
  };

  const change = async (slug: string, body: object) => {
    const result = await adminApi<AdminMenu>(`/categories/${slug}`, { method: "PATCH", body });
    if (result.ok) onMenu(result.data);
    return result;
  };

  const add = async () => {
    const created = await adminApi<AdminCategory>("/categories", { method: "POST", body: { name, itemLabel } });
    if (!created.ok) return setError(failure(created));
    const { slug } = created.data;
    // The category exists from here on. If a later step fails it stays hidden.
    let problem: string | undefined;
    if (photo) {
      const sent = await adminApi<AdminMenu>(`/categories/${slug}/image`, {
        method: "PUT",
        file: photo,
        headers: { "Content-Type": photo.type },
      });
      if (!sent.ok) problem = failure(sent);
      else if (shown) {
        const published = await change(slug, { active: true });
        if (!published.ok) problem = failure(published);
      }
    }
    onAdded();
    if (problem) notify(`${created.data.name} was added but is still hidden. ${problem}`, "bad");
    else notify(photo && shown ? `${created.data.name} added. It appears once it has an item.` : `${created.data.name} added, hidden for now.`);
    onClose();
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(undefined);
    if (name.trim().length < 2) return setError("Give the category a name.");
    if (itemLabel.trim().length < 2) return setError("Say what one item is called.");
    setBusy(true);
    if (!c) await add();
    else {
      const result = await change(c.slug, { name, itemLabel });
      if (result.ok) {
        notify("Category saved.");
        onClose();
      } else setError(failure(result));
    }
    setBusy(false);
  };

  const archive = async () => {
    if (!c || !window.confirm(`Archive ${c.name}? It and its ${items(c.products)} leave the website. You can restore it later.`)) return;
    setBusy(true);
    const result = await change(c.slug, { archived: true });
    setBusy(false);
    if (!result.ok) return setError(failure(result));
    notify(`${c.name} is archived.`);
    onClose();
  };

  return (
    <Sheet title={c?.name ?? "New category"} side="full" onClose={close}>
      <form className="flex min-h-0 flex-1 flex-col" onSubmit={(e) => void submit(e)}>
        <div className="flex-1 space-y-6 overflow-y-auto p-5">
          <PhotoUpload<AdminMenu>
            path={`/categories/${c?.slug}/image`}
            slug={c?.slug ?? ""}
            name={c?.name ?? "the new category"}
            current={c?.image ?? null}
            onSaved={onMenu}
            onPick={c ? undefined : setPhoto}
          />
          <TextField id="category-name" label="Name" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />
          <div>
            <TextField
              id="category-label"
              label="One item is called"
              maxLength={40}
              placeholder="Burger"
              value={itemLabel}
              onChange={(e) => setItemLabel(e.target.value)}
            />
            <p className="mt-2 text-sm text-muted">Shown beside item names in carts and on tickets.</p>
          </div>
          {c ? (
            <button type="button" disabled={busy} onClick={() => void archive()} className={button("dangerOutline", "sm", "w-full")}>
              <Archive size={18} aria-hidden />
              Archive this category
            </button>
          ) : (
            <div className="border-t border-border pt-3">
              <Switch label="Show on the website" showLabel checked={shown && photo !== null} disabled={!photo} onChange={setShown} />
              {!photo && <p className="text-sm text-muted">Needs a photo first. Without one it is added hidden.</p>}
            </div>
          )}
        </div>
        <div className="pb-safe space-y-3 border-t border-border px-5 pt-4">
          {error && (
            <p role="alert" className="text-danger">
              {error}
            </p>
          )}
          <div className="flex gap-2">
            <button type="button" onClick={close} className={button("outline", "md", "flex-1")}>
              Cancel
            </button>
            <button type="submit" disabled={busy} className={button("primary", "md", "flex-1")}>
              {busy ? "Saving…" : c ? "Save" : "Add category"}
            </button>
          </div>
        </div>
      </form>
    </Sheet>
  );
}
