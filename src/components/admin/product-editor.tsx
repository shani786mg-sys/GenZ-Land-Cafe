"use client";

import { Archive } from "lucide-react";
import { useState, type FormEvent } from "react";
import { newRow, OptionRows, type OptionRow } from "@/components/admin/option-rows";
import { PhotoUpload } from "@/components/admin/photo-upload";
import { inputStyle, Segments, Switch } from "@/components/admin/ui";
import { TextArea, TextField } from "@/components/checkout/field";
import { button } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { adminApi, failure, notify } from "@/lib/admin/client";
import type { AdminCategory, AdminProduct } from "@/lib/admin/types";
import { formatPrice } from "@/lib/pricing";

/** "1,200" → 120000 paisa. Null when it isn't a whole number of rupees. */
export function parseRupees(text: string): number | null {
  const clean = text.replace(/[,\s]/g, "");
  return /^\d{1,6}$/.test(clean) ? Number(clean) * 100 : null;
}

type Kind = "single" | "size" | "portion";

const kindOf = (p: AdminProduct | null): Kind =>
  !p || p.price !== null || p.variants.length === 0 ? "single" : p.type === "quantity" ? "portion" : "size";
const rowsOf = (p: AdminProduct | null): OptionRow[] =>
  (p?.variants ?? []).map((v) => ({
    key: v.id,
    id: v.id,
    name: v.name,
    detail: v.detail ?? "",
    price: String(v.price / 100),
  }));
const starters = {
  size: () => [newRow("Small"), newRow("Medium"), newRow("Large")],
  portion: () => [newRow("Half"), newRow("Full")],
};

/** Adds a product (`product` is null) or edits one. */
export function ProductEditor({
  product: p,
  category: startCategory = "",
  categories,
  slugs,
  onChange,
  onClose,
}: {
  product: AdminProduct | null;
  category?: string;
  categories: AdminCategory[];
  slugs: string[];
  /** Called for every saved step, so the list is right even if a later step fails */
  onChange: (p: AdminProduct) => void;
  onClose: () => void;
}) {
  const [name, setName] = useState(p?.name ?? "");
  const [category, setCategory] = useState(p?.category ?? startCategory);
  const [description, setDescription] = useState(p?.description ?? "");
  const [serving, setServing] = useState(p?.serving ?? "");
  const [featured, setFeatured] = useState(p?.featured ?? false);
  const [shown, setShown] = useState(p ? p.status === "published" : true);
  const [kind, setKind] = useState<Kind>(kindOf(p));
  const [price, setPrice] = useState(p?.price ? String(p.price / 100) : "");
  const [rows, setRows] = useState<OptionRow[]>(rowsOf(p));
  const [photo, setPhoto] = useState<Blob | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  const pricing =
    kind === "single"
      ? { kind, price: parseRupees(price) ?? 0 }
      : {
          kind,
          options: rows.map((r) => ({
            ...(r.id && { id: r.id }),
            name: r.name.trim(),
            detail: r.detail.trim() || null,
            price: parseRupees(r.price) ?? 0,
          })),
        };
  const before = p && {
    kind: kindOf(p),
    ...(p.price !== null
      ? { price: p.price }
      : { options: p.variants.map((v) => ({ id: v.id, name: v.name, detail: v.detail, price: v.price })) }),
  };
  const repriced = JSON.stringify(pricing) !== JSON.stringify(before);

  // Only what changed is sent, so two people editing different things don't clash.
  const change = {
    ...(name.trim() !== (p?.name ?? "") && { name }),
    ...(category !== (p?.category ?? "") && { category }),
    ...(description.trim() !== (p?.description ?? "") && { description }),
    ...(serving.trim() !== (p?.serving ?? "") && { serving }),
    ...(featured !== (p?.featured ?? false) && { featured }),
    ...(repriced && { pricing }),
  };
  const listed = p?.status === "published";
  const dirty = p
    ? Object.keys(change).length > 0 || shown !== listed
    : Boolean(name || description || serving || price || photo || rows.length > 0);

  /** What customers would notice about prices, one line each */
  const effects = (() => {
    if (!p || !listed || !repriced) return [];
    const old = p.price !== null ? [{ id: "", name: "Price", price: p.price }] : p.variants;
    const next =
      kind === "single"
        ? [{ id: "", name: "Price", price: parseRupees(price) ?? 0 }]
        : rows.map((r) => ({ id: r.id, name: r.name.trim(), price: parseRupees(r.price) ?? 0 }));
    return [
      ...next.flatMap((n) => {
        const was = old.find((o) => o.id === n.id);
        return was?.price === n.price ? [] : [{ name: n.name, from: was?.price ?? null, to: n.price as number | null }];
      }),
      ...old.filter((o) => !next.some((n) => n.id === o.id)).map((o) => ({ name: o.name, from: o.price, to: null })),
    ];
  })();

  const close = () => {
    if (busy) return;
    if (dirty && !window.confirm("Close without saving your changes?")) return;
    onClose();
  };

  const save = async () => {
    setBusy(true);
    const result = p
      ? await adminApi<AdminProduct>(`/products/${p.id}`, {
          method: "PATCH",
          body: { ...change, ...(shown !== listed && { active: shown }) },
        })
      : await adminApi<AdminProduct>("/products", {
          method: "POST",
          body: { name, category, description, serving, featured, pricing },
        });
    setConfirming(false);
    if (!result.ok) {
      setBusy(false);
      return setError(failure(result));
    }
    let saved = result.data;
    if (!p) {
      // The product exists from here on. If a later step fails it stays hidden.
      const steps = [
        ...(photo
          ? [() => adminApi<AdminProduct>(`/products/${saved.id}/image`, { method: "PUT", file: photo, headers: { "Content-Type": photo.type } })]
          : []),
        ...(shown ? [() => adminApi<AdminProduct>(`/products/${saved.id}`, { method: "PATCH", body: { active: true } })] : []),
      ];
      for (const step of steps) {
        const done = await step();
        if (!done.ok) {
          setBusy(false);
          onChange(saved);
          notify(`${saved.name} was added but is still hidden. ${failure(done)}`, "bad");
          return onClose();
        }
        saved = done.data;
      }
    }
    setBusy(false);
    onChange(saved);
    notify(p ? `${saved.name} saved.` : shown ? `${saved.name} is on the website.` : `${saved.name} added, hidden for now.`);
    onClose();
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setError(undefined);
    if (name.trim().length < 2) return setError("Give the item a name.");
    if (!category) return setError("Choose a category.");
    if (kind !== "single" && rows.length < 2) return setError(`Add at least two ${kind}s, or use one price.`);
    if (kind !== "single" && rows.some((r) => !r.name.trim())) return setError(`Give every ${kind} a name.`);
    const typed = kind === "single" ? [price] : rows.map((r) => r.price);
    if (typed.some((t) => !parseRupees(t))) return setError("Prices must be whole rupees, Rs 1 or more.");
    if (p && !dirty) return onClose();
    if (effects.length > 0) return setConfirming(true);
    void save();
  };

  const archive = async () => {
    if (!p || !window.confirm(`Archive ${p.name}? It leaves the website. You can restore it later, and past orders keep it.`)) return;
    setBusy(true);
    const result = await adminApi<AdminProduct>(`/products/${p.id}`, { method: "PATCH", body: { archived: true } });
    setBusy(false);
    if (!result.ok) return setError(failure(result));
    onChange(result.data);
    notify(`${p.name} is archived.`);
    onClose();
  };

  const parent = categories.find((c) => c.slug === category);
  return (
    <Sheet title={p?.name ?? "New product"} side="full" onClose={close}>
      <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
        <div className="flex-1 space-y-6 overflow-y-auto p-5">
          <PhotoUpload<AdminProduct>
            path={`/products/${p?.id}/image`}
            slug={p?.id ?? ""}
            name={p?.name ?? "the new product"}
            current={p?.image ?? null}
            others={p ? slugs : []}
            onSaved={onChange}
            onPick={p ? undefined : setPhoto}
            removable
          />
          <TextField id="product-name" label="Name" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />
          <div>
            <label htmlFor="product-category" className="font-semibold">
              Category
            </label>
            <select
              id="product-category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className={`${inputStyle} mt-2 min-h-13 w-full bg-surface`}
            >
              {!category && <option value="">Choose a category</option>}
              {categories
                .filter((c) => c.status !== "archived" || c.slug === category)
                .map((c) => (
                  <option key={c.slug} value={c.slug}>
                    {c.name}
                    {c.status !== "published" && ` (${c.status})`}
                  </option>
                ))}
            </select>
          </div>
          <TextArea
            id="product-description"
            label="Description"
            optional
            rows={3}
            maxLength={300}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
          <TextField
            id="product-serving"
            label="Serving"
            optional
            maxLength={40}
            placeholder="6 pcs"
            value={serving}
            onChange={(e) => setServing(e.target.value)}
          />
          <fieldset>
            <legend className="mb-2 font-semibold">Price</legend>
            <Segments<Kind>
              label="How it is priced"
              value={kind}
              onChange={(next) => {
                setKind(next);
                if (next !== "single" && rows.length === 0) setRows(starters[next]());
              }}
              options={[
                { id: "single", label: "One price" },
                { id: "size", label: "Sizes" },
                { id: "portion", label: "Portions" },
              ]}
            />
            <div className="mt-4">
              {kind === "single" ? (
                <label className="flex items-center gap-2">
                  <span className="sr-only">Price</span>
                  <span className="text-muted">Rs</span>
                  <input
                    inputMode="numeric"
                    value={price}
                    onChange={(e) => setPrice(e.target.value)}
                    className={`${inputStyle} w-32 text-right font-bold tabular-nums`}
                  />
                </label>
              ) : (
                <OptionRows kind={kind} rows={rows} onChange={setRows} />
              )}
            </div>
            {p && <p className="mt-3 text-sm text-muted">New orders use the new price. Orders already placed keep theirs.</p>}
          </fieldset>
          <div className="border-t border-border pt-3">
            <div>
              <Switch label="Show on the website" showLabel checked={shown} onChange={setShown} />
              {shown && parent && parent.status !== "published" && (
                <p className="pb-2 text-sm text-primary">
                  {parent.name} is {parent.status}, so customers won&apos;t see this until you show the category.
                </p>
              )}
            </div>
            <Switch label="Featured" showLabel checked={featured} onChange={setFeatured} />
          </div>
          {p && (
            <button type="button" disabled={busy} onClick={() => void archive()} className={button("dangerOutline", "sm", "w-full")}>
              <Archive size={18} aria-hidden />
              Archive this product
            </button>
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
              {busy ? "Saving…" : p ? "Save" : "Add product"}
            </button>
          </div>
        </div>
      </form>
      {confirming && (
        <Sheet title="Check the new price" side="bottom" width="26rem" onClose={() => setConfirming(false)}>
          <div className="space-y-5 overflow-y-auto p-5">
            <ul className="space-y-2">
              {effects.map((e, i) => (
                <li key={i} className="flex items-baseline justify-between gap-4">
                  <span>{e.name}</span>
                  <span className="price">
                    {e.from !== null && <span className="font-medium text-muted">{formatPrice(e.from)} to </span>}
                    {e.to === null ? (
                      <span className="text-danger">removed</span>
                    ) : (
                      <span className="text-lg text-primary">{formatPrice(e.to)}</span>
                    )}
                  </span>
                </li>
              ))}
            </ul>
            <p className="text-sm text-muted">Customers see this straight away.</p>
            <div className="flex gap-2">
              <button type="button" onClick={() => setConfirming(false)} className={button("outline", "md", "flex-1")}>
                Go back
              </button>
              <button type="button" disabled={busy} onClick={() => void save()} className={button("primary", "md", "flex-1")}>
                {busy ? "Saving…" : "Change price"}
              </button>
            </div>
          </div>
        </Sheet>
      )}
    </Sheet>
  );
}
