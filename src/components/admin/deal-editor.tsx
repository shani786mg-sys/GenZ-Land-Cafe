"use client";

import { Archive } from "lucide-react";
import { useState, type FormEvent, type ReactNode } from "react";
import { ComboItems, type ComboRow } from "@/components/admin/combo-items";
import { DateFields, datesOf, DiscountFields, readTerms, termsOf, type TermsForm } from "@/components/admin/offer-fields";
import { PhotoUpload } from "@/components/admin/photo-upload";
import { parseRupees } from "@/components/admin/product-editor";
import { Segments, Switch } from "@/components/admin/ui";
import { TextArea, TextField } from "@/components/checkout/field";
import { button } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { adminApi, failure, notify } from "@/lib/admin/client";
import type { AdminDeal, AdminMenu, AdminPromoCode } from "@/lib/admin/types";
import { formatPrice } from "@/lib/pricing";

/** The frame both editors share: scrolling fields, the error and the buttons. */
function EditorSheet({
  title,
  dirty,
  busy,
  error,
  saveLabel,
  onSubmit,
  onArchive,
  onClose,
  children,
}: {
  title: string;
  dirty: boolean;
  busy: boolean;
  error: string | undefined;
  saveLabel: string;
  onSubmit: () => void;
  onArchive?: () => void;
  onClose: () => void;
  children: ReactNode;
}) {
  const close = () => {
    if (busy) return;
    if (dirty && !window.confirm("Close without saving your changes?")) return;
    onClose();
  };
  return (
    <Sheet title={title} side="full" onClose={close}>
      <form
        noValidate
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          onSubmit();
        }}
        className="flex min-h-0 flex-1 flex-col"
      >
        <div className="flex-1 space-y-6 overflow-y-auto p-5">
          {children}
          {onArchive && (
            <button type="button" disabled={busy} onClick={onArchive} className={button("dangerOutline", "sm", "w-full")}>
              <Archive size={18} aria-hidden />
              Archive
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
              {busy ? "Saving…" : saveLabel}
            </button>
          </div>
        </div>
      </form>
    </Sheet>
  );
}

const placedNote = "Customers see changes straight away. Orders already placed keep their price.";

interface DealForm extends TermsForm {
  title: string;
  description: string;
  price: string;
  items: ComboRow[];
}

/** Adds a deal (`deal` is null) or edits one. */
export function DealEditor({
  deal,
  menu,
  onChange,
  onClose,
}: {
  deal: AdminDeal | null;
  menu: AdminMenu;
  /** Called for every saved step, so the list is right even if a later step fails */
  onChange: (deal: AdminDeal) => void;
  onClose: () => void;
}) {
  const [start] = useState<DealForm>(() => ({
    ...termsOf(deal, menu, false),
    title: deal?.title ?? "",
    description: deal?.description ?? "",
    price: deal?.price ? String(deal.price / 100) : "",
    items: deal?.items ?? [],
  }));
  const [form, setForm] = useState(start);
  const [type, setType] = useState<AdminDeal["kind"]>(deal?.kind ?? "combo");
  const [active, setActive] = useState(deal?.active ?? false);
  const [photo, setPhoto] = useState<Blob | null>(null);
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const set = (change: Partial<DealForm>) => {
    setForm((f) => ({ ...f, ...change }));
    setError(undefined);
  };

  const edited = JSON.stringify(form) !== JSON.stringify(start);
  const dirty = edited || photo !== null || active !== (deal?.active ?? false);
  const separately = form.items.reduce((sum, i) => sum + i.price * i.quantity, 0);
  const price = parseRupees(form.price);

  const read = () => {
    const text = { title: form.title.trim(), description: form.description.trim() || null };
    if (text.title.length < 2) return "Give the deal a name.";
    if (type !== "combo") {
      const terms = readTerms(form, form.everything);
      return typeof terms === "string" ? terms : { ...text, ...terms };
    }
    if (form.items.some((i) => i.quantity < 1 || i.quantity > 20)) return "Each item needs a quantity from 1 to 20.";
    if (form.items.reduce((n, i) => n + i.quantity, 0) < 2) return "A combo needs at least two items.";
    if (!price) return "The combo price must be whole rupees.";
    if (price >= separately)
      return `These items cost ${formatPrice(separately)} bought one by one. A combo has to cost less.`;
    return {
      ...text,
      kind: type,
      price,
      items: form.items.map(({ productId, variantId, quantity }) => ({ productId, variantId, quantity })),
      ...datesOf(form),
    };
  };

  const save = async () => {
    setError(undefined);
    const details = read();
    if (typeof details === "string") return setError(details);
    if (deal && !dirty) return onClose();
    setBusy(true);
    const result = deal
      ? await adminApi<AdminDeal>(`/deals/${deal.id}`, {
          method: "PATCH",
          body: { ...(edited && { details }), ...(active !== deal.active && { active }) },
        })
      : await adminApi<AdminDeal>("/deals", { method: "POST", body: details });
    if (!result.ok) {
      setBusy(false);
      return setError(failure(result));
    }
    let saved = result.data;
    if (!deal) {
      // The deal exists from here on. If a later step fails it stays switched off.
      const steps = [
        ...(photo
          ? [() => adminApi<AdminDeal>(`/deals/${saved.id}/image`, { method: "PUT", file: photo, headers: { "Content-Type": photo.type } })]
          : []),
        ...(active ? [() => adminApi<AdminDeal>(`/deals/${saved.id}`, { method: "PATCH", body: { active: true } })] : []),
      ];
      for (const step of steps) {
        const done = await step();
        if (!done.ok) {
          onChange(saved);
          notify(`${saved.title} was added but is still off. ${failure(done)}`, "bad");
          return onClose();
        }
        saved = done.data;
      }
    }
    onChange(saved);
    notify(`${saved.title} saved${saved.active ? "" : ", switched off"}.`);
    onClose();
  };

  const archive = async () => {
    if (!deal || !window.confirm(`Archive ${deal.title}? It leaves the website. You can restore it later, and past orders keep it.`))
      return;
    setBusy(true);
    const result = await adminApi<AdminDeal>(`/deals/${deal.id}`, { method: "PATCH", body: { archived: true } });
    setBusy(false);
    if (!result.ok) return setError(failure(result));
    onChange(result.data);
    notify(`${deal.title} is archived.`);
    onClose();
  };

  return (
    <EditorSheet
      title={deal?.title ?? "New deal"}
      dirty={dirty}
      busy={busy}
      error={error}
      saveLabel={deal ? "Save" : "Add deal"}
      onSubmit={() => void save()}
      onArchive={deal ? () => void archive() : undefined}
      onClose={onClose}
    >
      {(!deal || deal.kind !== "combo") && (
        <Segments<AdminDeal["kind"]>
          label="Kind of deal"
          value={type}
          onChange={(kind) => {
            setType(kind);
            if (kind !== "combo") set({ kind });
          }}
          options={[
            ...(deal ? [] : [{ id: "combo" as const, label: "Combo" }]),
            { id: "percent", label: "Percent off" },
            { id: "fixed", label: "Rupees off" },
          ]}
        />
      )}
      <TextField id="deal-title" label="Name" maxLength={80} value={form.title} onChange={(e) => set({ title: e.target.value })} />
      <TextArea
        id="deal-description"
        label="Description"
        optional
        rows={2}
        maxLength={300}
        value={form.description}
        onChange={(e) => set({ description: e.target.value })}
      />
      {type === "combo" ? (
        <>
          <ComboItems menu={menu} rows={form.items} onChange={(items) => set({ items })} />
          <div>
            <TextField
              id="deal-price"
              label="Combo price, Rs"
              inputMode="numeric"
              value={form.price}
              onChange={(e) => set({ price: e.target.value })}
            />
            {separately > 0 && (
              <p role="status" className="mt-2 text-sm text-muted">
                Bought one by one: {formatPrice(separately)}.
                {price !== null && price > 0 && price < separately && ` Customers save ${formatPrice(separately - price)}.`}
              </p>
            )}
          </div>
        </>
      ) : (
        <DiscountFields form={form} set={set} menu={menu} offOrder={form.everything} />
      )}
      <DateFields form={form} set={set} />
      <PhotoUpload<AdminDeal>
        path={`/deals/${deal?.id}/image`}
        slug={deal?.id ?? ""}
        name={deal?.title ?? "the new deal"}
        current={deal?.image ?? null}
        onSaved={onChange}
        onPick={deal ? undefined : setPhoto}
        removable
        withoutPhoto={type === "combo" ? undefined : "The deal is then shown without one."}
      />
      <div className="border-t border-border pt-3">
        <Switch label="Active" showLabel checked={active} onChange={setActive} />
        <p className="text-sm text-muted">{deal ? placedNote : "Customers see an active deal between its start and end."}</p>
      </div>
    </EditorSheet>
  );
}

interface CodeForm extends TermsForm {
  code: string;
  usageLimit: string;
  perCustomer: string;
}

/** Blank is no limit. undefined when it isn't a whole number. */
const readLimit = (text: string) =>
  text.trim() === "" ? null : /^[1-9]\d{0,5}$/.test(text.trim()) ? Number(text) : undefined;

export function CodeEditor({
  promo,
  menu,
  onChange,
  onClose,
}: {
  promo: AdminPromoCode | null;
  menu: AdminMenu;
  onChange: (promo: AdminPromoCode) => void;
  onClose: () => void;
}) {
  const [start] = useState<CodeForm>(() => ({
    ...termsOf(promo, menu, true),
    code: promo?.code ?? "",
    usageLimit: String(promo?.usageLimit ?? ""),
    perCustomer: String(promo?.perCustomerLimit ?? ""),
  }));
  const [form, setForm] = useState(start);
  const [active, setActive] = useState(promo?.active ?? false);
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const set = (change: Partial<CodeForm>) => {
    setForm((f) => ({ ...f, ...change }));
    setError(undefined);
  };
  const edited = JSON.stringify(form) !== JSON.stringify(start);
  const dirty = edited || active !== (promo?.active ?? false);

  const save = async () => {
    setError(undefined);
    if (form.code.trim().length < 3) return setError("The code needs at least 3 characters.");
    const terms = readTerms(form, true);
    if (typeof terms === "string") return setError(terms);
    const usageLimit = readLimit(form.usageLimit);
    const perCustomerLimit = readLimit(form.perCustomer);
    if (usageLimit === undefined || perCustomerLimit === undefined)
      return setError("Limits must be whole numbers. Leave them empty for no limit.");
    if (promo && !dirty) return onClose();
    const details = { ...terms, usageLimit, perCustomerLimit };
    setBusy(true);
    let result = promo
      ? await adminApi<AdminPromoCode>(`/promo-codes/${promo.id}`, {
          method: "PATCH",
          body: { ...(edited && { details }), ...(active !== promo.active && { active }) },
        })
      : await adminApi<AdminPromoCode>("/promo-codes", { method: "POST", body: { code: form.code.trim(), details } });
    if (result.ok && !promo && active) {
      const made = result.data;
      result = await adminApi<AdminPromoCode>(`/promo-codes/${made.id}`, { method: "PATCH", body: { active: true } });
      if (!result.ok) {
        onChange(made);
        notify(`${made.code} was added but is still off. ${failure(result)}`, "bad");
        return onClose();
      }
    }
    setBusy(false);
    if (!result.ok) return setError(failure(result));
    onChange(result.data);
    notify(`${result.data.code} saved${result.data.active ? "" : ", switched off"}.`);
    onClose();
  };

  const archive = async () => {
    if (!promo || !window.confirm(`Archive ${promo.code}? It stops working. You can restore it later.`)) return;
    setBusy(true);
    const result = await adminApi<AdminPromoCode>(`/promo-codes/${promo.id}`, { method: "PATCH", body: { archived: true } });
    setBusy(false);
    if (!result.ok) return setError(failure(result));
    onChange(result.data);
    notify(`${promo.code} is archived.`);
    onClose();
  };

  return (
    <EditorSheet
      title={promo?.code ?? "New promo code"}
      dirty={dirty}
      busy={busy}
      error={error}
      saveLabel={promo ? "Save" : "Add code"}
      onSubmit={() => void save()}
      onArchive={promo ? () => void archive() : undefined}
      onClose={onClose}
    >
      {!promo && (
        <div>
          <TextField
            id="promo-text"
            label="Code"
            maxLength={40}
            autoComplete="off"
            autoCapitalize="characters"
            value={form.code}
            onChange={(e) => set({ code: e.target.value.toUpperCase() })}
          />
          <p className="mt-2 text-sm text-muted">Customers type this at checkout. It can&apos;t be changed later.</p>
        </div>
      )}
      <Segments<TermsForm["kind"]>
        label="Kind of discount"
        value={form.kind}
        onChange={(kind) => set({ kind })}
        options={[
          { id: "percent", label: "Percent off" },
          { id: "fixed", label: "Rupees off" },
        ]}
      />
      <DiscountFields form={form} set={set} menu={menu} offOrder />
      <div>
        <div className="grid items-end gap-4 sm:grid-cols-2">
          <TextField
            id="promo-limit"
            label="Uses in total"
            optional
            inputMode="numeric"
            value={form.usageLimit}
            onChange={(e) => set({ usageLimit: e.target.value })}
          />
          <TextField
            id="promo-customer"
            label="Uses per customer"
            optional
            inputMode="numeric"
            value={form.perCustomer}
            onChange={(e) => set({ perCustomer: e.target.value })}
          />
        </div>
        <p className="mt-2 text-sm text-muted">
          Customers are told apart by phone number, so someone with two numbers counts twice.
        </p>
      </div>
      <DateFields form={form} set={set} />
      <div className="border-t border-border pt-3">
        <Switch label="Active" showLabel checked={active} onChange={setActive} />
        {promo && <p className="text-sm text-muted">{placedNote}</p>}
      </div>
    </EditorSheet>
  );
}
