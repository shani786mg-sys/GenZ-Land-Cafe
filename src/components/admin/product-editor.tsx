"use client";

import { useState, type FormEvent } from "react";
import { PhotoUpload } from "@/components/admin/photo-upload";
import { Switch } from "@/components/admin/ui";
import { TextArea, TextField } from "@/components/checkout/field";
import { button } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { adminApi, failure, notify } from "@/lib/admin/client";
import type { AdminProduct } from "@/lib/admin/types";
import { formatPrice } from "@/lib/pricing";

/** "1,200" → 120000 paisa. Null when it isn't a whole number of rupees. */
export function parseRupees(text: string): number | null {
  const clean = text.replace(/[,\s]/g, "");
  return /^\d{1,6}$/.test(clean) ? Number(clean) * 100 : null;
}

export function ProductEditor({
  product: p,
  slugs,
  onChange,
  onClose,
}: {
  product: AdminProduct;
  slugs: string[];
  onChange: (p: AdminProduct) => void;
  onClose: () => void;
}) {
  const prices = p.price === null ? p.variants : [{ id: "", name: "Price", detail: null, price: p.price }];
  const [name, setName] = useState(p.name);
  const [description, setDescription] = useState(p.description ?? "");
  const [featured, setFeatured] = useState(p.featured);
  const [typed, setTyped] = useState(() => Object.fromEntries(prices.map((v) => [v.id, String(v.price / 100)])));
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  const invalid = prices.filter((v) => !parseRupees(typed[v.id] ?? ""));
  const changed = prices.flatMap((v) => {
    const next = parseRupees(typed[v.id] ?? "");
    return next && next !== v.price ? [{ ...v, next }] : [];
  });

  const save = async () => {
    // Only what changed is sent, so two people editing different things don't clash.
    const body = {
      ...(name.trim() !== p.name && { name }),
      ...(description.trim() !== (p.description ?? "") && { description }),
      ...(featured !== p.featured && { featured }),
      ...(p.price !== null && changed[0] && { price: changed[0].next }),
      ...(p.price === null && changed.length > 0 && { variants: changed.map((v) => ({ id: v.id, price: v.next })) }),
    };
    if (Object.keys(body).length === 0) return onClose();
    setBusy(true);
    const result = await adminApi<AdminProduct>(`/products/${p.id}`, { method: "PATCH", body });
    setBusy(false);
    setConfirming(false);
    if (!result.ok) return setError(failure(result));
    onChange(result.data);
    notify(`${result.data.name} saved.`);
    onClose();
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setError(undefined);
    if (name.trim().length < 2) return setError("Give the item a name.");
    if (invalid.length > 0) return setError("Prices must be whole rupees, Rs 1 or more.");
    if (changed.length > 0) return setConfirming(true);
    void save();
  };

  return (
    <Sheet title={p.name} side="full" onClose={onClose}>
      <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
        <div className="flex-1 space-y-6 overflow-y-auto p-5">
          <PhotoUpload<AdminProduct>
            path={`/products/${p.id}/image`}
            slug={p.id}
            name={p.name}
            current={p.image}
            others={slugs}
            onSaved={onChange}
            removable
          />
          <TextField id="product-name" label="Name" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />
          <TextArea
            id="product-description"
            label="Description"
            optional
            rows={3}
            maxLength={300}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
          <fieldset>
            <legend className="font-semibold">{p.price === null ? `Price by ${p.variantLabel?.toLowerCase() ?? "option"}` : "Price"}</legend>
            <div className="mt-2 space-y-3">
              {prices.map((v) => (
                <label key={v.id} className="flex items-center justify-between gap-4">
                  <span className={p.price === null ? "" : "sr-only"}>
                    {v.name} {v.detail && <span className="text-sm text-muted">{v.detail}</span>}
                  </span>
                  <span className="flex items-center gap-2">
                    <span className="text-muted">Rs</span>
                    <input
                      inputMode="numeric"
                      value={typed[v.id] ?? ""}
                      onChange={(e) => {
                        const { value } = e.target;
                        setTyped((t) => ({ ...t, [v.id]: value }));
                      }}
                      className="min-h-11 w-32 rounded-sm border border-control bg-background px-3 text-right text-base font-bold tabular-nums"
                    />
                  </span>
                </label>
              ))}
            </div>
            <p className="mt-3 text-sm text-muted">New orders use the new price. Orders already placed keep theirs.</p>
          </fieldset>
          <div className="border-t border-border pt-3">
            <Switch label="Featured" showLabel checked={featured} onChange={setFeatured} />
          </div>
        </div>
        <div className="pb-safe space-y-3 border-t border-border px-5 pt-4">
          {error && (
            <p role="alert" className="text-danger">
              {error}
            </p>
          )}
          <div className="flex gap-2">
            <button type="button" onClick={onClose} className={button("outline", "md", "flex-1")}>
              Cancel
            </button>
            <button type="submit" disabled={busy} className={button("primary", "md", "flex-1")}>
              {busy ? "Saving…" : "Save"}
            </button>
          </div>
        </div>
      </form>
      {confirming && (
        <Sheet title="Check the new price" side="bottom" width="26rem" onClose={() => setConfirming(false)}>
          <div className="space-y-5 overflow-y-auto p-5">
            <ul className="space-y-2">
              {changed.map((v) => (
                <li key={v.id} className="flex items-baseline justify-between gap-4">
                  <span>{p.price === null ? v.name : p.name}</span>
                  <span className="price">
                    <span className="font-medium text-muted">{formatPrice(v.price)}</span> to{" "}
                    <span className="text-lg text-primary">{formatPrice(v.next)}</span>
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
