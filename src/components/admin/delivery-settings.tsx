"use client";

import { Plus, Trash2 } from "lucide-react";
import { useId, useState } from "react";
import { parseRupees } from "@/components/admin/product-editor";
import { Empty, Failed, inputStyle, Loading, PageHead, Panel, Switch } from "@/components/admin/ui";
import { parseMinutes, useSettings, type SaveSettings } from "@/components/admin/use-settings";
import { button, iconButton } from "@/components/ui/button";
import type { Settings, ZoneConfig } from "@/lib/admin/types";
import type { DeliveryCircle } from "@/lib/types";

export function DeliverySettings() {
  const { data, error, reload, save, saving, version } = useSettings();
  return (
    <>
      <PageHead title="Delivery Settings" />
      {!data ? (
        error ? <Failed message={error} retry={reload} /> : <Loading />
      ) : (
        <div className="max-w-4xl space-y-6">
          <Service data={data} save={save} saving={saving} />
          <Coverage circle={data.config.coverage} save={save} saving={saving} />
          <Zones key={version} zones={data.config.zones} save={save} saving={saving} />
        </div>
      )}
    </>
  );
}

function Coverage({ circle, save, saving }: { circle: DeliveryCircle | null; save: SaveSettings; saving: boolean }) {
  const fields = { latitude: "Café latitude", longitude: "Café longitude", radiusKm: "Delivery radius, km" };
  const keys = Object.keys(fields) as (keyof DeliveryCircle)[];
  const [draft, setDraft] = useState({
    latitude: String(circle?.latitude ?? ""),
    longitude: String(circle?.longitude ?? ""),
    radiusKm: String(circle?.radiusKm ?? ""),
  });
  const [error, setError] = useState<string | null>(null);
  const dirty = keys.some((key) => draft[key] !== String(circle?.[key] ?? ""));
  const submit = async () => {
    const latitude = Number(draft.latitude);
    const longitude = Number(draft.longitude);
    const radiusKm = Number(draft.radiusKm);
    if (keys.some((k) => !draft[k].trim() || !Number.isFinite(Number(draft[k]))) ||
        Math.abs(latitude) > 90 || Math.abs(longitude) > 180 || radiusKm <= 0 || radiusKm > 500)
      return setError("Enter valid café coordinates and a radius above 0 and up to 500 km.");
    const failure = await save({ coverage: { latitude, longitude, radiusKm } }, "Delivery radius saved.");
    setError(failure);
    if (!failure) setDraft({ latitude: String(latitude), longitude: String(longitude), radiusKm: String(radiusKm) });
  };
  return (
    <Panel
      title="Delivery radius"
      note="A straight-line limit from the café pin, applied to every delivery area. Pickup is unaffected."
    >
      <div className="grid gap-4 sm:grid-cols-3">
        {keys.map((key) => (
          <label key={key} className="text-sm text-muted">
            {fields[key]}
            <input
              type="number"
              step="any"
              disabled={saving}
              value={draft[key]}
              className={`${inputStyle} mt-1 w-full text-foreground`}
              onChange={(e) => setDraft({ ...draft, [key]: e.target.value })}
            />
          </label>
        ))}
      </div>
      {error && <p role="alert" className="mt-3 text-danger">{error}</p>}
      <button type="button" disabled={saving || !dirty} onClick={submit} className={button("primary", "sm", "mt-4")}>
        Save radius
      </button>
    </Panel>
  );
}

function Service({ data, save, saving }: { data: Settings; save: SaveSettings; saving: boolean }) {
  const { service } = data.config;
  const [error, setError] = useState<string | null>(null);
  const change = async (key: "deliveryEnabled" | "pickupEnabled", on: boolean) => {
    const name = key === "deliveryEnabled" ? "Delivery" : "Pickup";
    setError(await save({ service: { ...service, [key]: on } }, `${name} is ${on ? "offered" : "not offered"}.`));
  };
  return (
    <Panel
      title="How customers can order"
      note="What the café offers in general. To stop for an hour, use the pause buttons in Online ordering instead."
    >
      <div className="divide-y divide-border">
        {(["deliveryEnabled", "pickupEnabled"] as const).map((key) => (
          <div key={key} className="flex items-center justify-between gap-4 py-1">
            <span className="font-semibold">{key === "deliveryEnabled" ? "Delivery" : "Pickup from the café"}</span>
            <Switch
              label={key === "deliveryEnabled" ? "Offer delivery" : "Offer pickup"}
              checked={service[key]}
              disabled={saving}
              onChange={(on) => void change(key, on)}
            />
          </div>
        ))}
      </div>
      {error && <p role="alert" className="mt-3 text-danger">{error}</p>}
    </Panel>
  );
}

interface Draft {
  key: number;
  id?: string;
  name: string;
  minimum: string;
  minutes: string;
  charges: { key: number; from: string; fee: string }[];
}
let nextKey = 0;
const rupees = (paisa: number) => String(paisa / 100);
const toDraft = (z: ZoneConfig): Draft => ({
  key: ++nextKey,
  id: z.id,
  name: z.name,
  minimum: rupees(z.minimumOrder),
  minutes: z.deliveryMinutes === null ? "" : String(z.deliveryMinutes),
  charges: z.charges.map((c) => ({ key: ++nextKey, from: rupees(c.from), fee: rupees(c.fee) })),
});
const blankZone = (): Draft => ({
  key: ++nextKey,
  name: "",
  minimum: "",
  minutes: "",
  charges: [{ key: ++nextKey, from: "0", fee: "" }],
});

function Zones({ zones, save, saving }: { zones: ZoneConfig[]; save: SaveSettings; saving: boolean }) {
  const [drafts, setDrafts] = useState(() => zones.map(toDraft));
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const edit = (next: Draft[]) => {
    setDrafts(next);
    setDirty(true);
    setError(null);
  };
  const change = (key: number, part: Partial<Draft>) => edit(drafts.map((d) => (d.key === key ? { ...d, ...part } : d)));

  const submit = async () => {
    const parsed: ZoneConfig[] = [];
    for (const d of drafts) {
      const name = d.name.trim();
      const label = name || "The new area";
      const minimumOrder = parseRupees(d.minimum);
      const deliveryMinutes = d.minutes.trim() === "0" ? 0 : parseMinutes(d.minutes);
      if (name.length < 2) return setError("Give every area a name.");
      if (minimumOrder === null) return setError(`${label}: enter the minimum order, or 0 for none.`);
      if (deliveryMinutes === undefined) return setError(`${label}: enter the delivery time in minutes, or leave it empty.`);
      const charges = d.charges.map((c) => ({ from: parseRupees(c.from), fee: parseRupees(c.fee) }));
      if (charges.some((c) => c.from === null || c.fee === null))
        return setError(`${label}: enter every delivery charge. Use 0 only if delivery is free.`);
      parsed.push({
        ...(d.id && { id: d.id }),
        name,
        minimumOrder,
        deliveryMinutes,
        charges: charges.map((c) => ({ from: c.from ?? 0, fee: c.fee ?? 0 })),
      });
    }
    setError(await save({ zones: parsed }, "Delivery areas saved."));
  };

  return (
    <Panel
      id="areas"
      title="Delivery areas"
      note="Travel time is added to preparation time. Enter 0 if your estimate already includes delivery. Set the actual charge for each area."
    >
      {drafts.length === 0 ? (
        <Empty>No delivery areas yet.</Empty>
      ) : (
        <ul className="space-y-4">
          {drafts.map((d) => (
            <li key={d.key}>
              <Zone draft={d} onChange={(part) => change(d.key, part)} onRemove={() => edit(drafts.filter((x) => x.key !== d.key))} />
            </li>
          ))}
        </ul>
      )}
      <div className="mt-5 flex flex-wrap items-center gap-3">
        <button type="button" onClick={() => edit([...drafts, blankZone()])} className={button("outline", "sm")}>
          <Plus size={18} aria-hidden />
          Add an area
        </button>
        <button type="button" disabled={!dirty || saving} onClick={() => void submit()} className={button("primary", "sm")}>
          {saving ? "Saving…" : "Save areas"}
        </button>
        {dirty && !error && <span className="text-sm text-primary">Not saved yet</span>}
      </div>
      {error && <p role="alert" className="mt-3 text-danger">{error}</p>}
    </Panel>
  );
}

function Zone({ draft: d, onChange, onRemove }: { draft: Draft; onChange: (part: Partial<Draft>) => void; onRemove: () => void }) {
  const id = useId();
  const name = d.name.trim() || "new area";
  const setCharge = (key: number, part: { from?: string; fee?: string }) =>
    onChange({ charges: d.charges.map((c) => (c.key === key ? { ...c, ...part } : c)) });
  return (
    <fieldset className="rounded-sm border border-border p-4">
      <legend className="sr-only">{name}</legend>
      <div className="grid gap-4 sm:grid-cols-[1.6fr_1fr_1fr_auto]">
        <div>
          <label htmlFor={`${id}-name`} className="text-sm text-muted">Area name</label>
          <input id={`${id}-name`} value={d.name} maxLength={80} onChange={(e) => onChange({ name: e.target.value })} className={`${inputStyle} mt-1 w-full`} />
        </div>
        <div>
          <label htmlFor={`${id}-min`} className="text-sm text-muted">Minimum order, Rs</label>
          <input id={`${id}-min`} inputMode="numeric" value={d.minimum} onChange={(e) => onChange({ minimum: e.target.value })} className={`${inputStyle} mt-1 w-full`} />
        </div>
        <div>
          <label htmlFor={`${id}-time`} className="text-sm text-muted">Travel time, minutes</label>
          <input id={`${id}-time`} inputMode="numeric" value={d.minutes} onChange={(e) => onChange({ minutes: e.target.value })} className={`${inputStyle} mt-1 w-full`} />
        </div>
        <button type="button" onClick={onRemove} aria-label={`Remove ${name}`} className={`${iconButton} self-end hover:text-danger!`}>
          <Trash2 size={18} aria-hidden />
        </button>
      </div>
      <div className="mt-4 space-y-2">
        {d.charges.map((c, i) => (
          <div key={c.key} className="flex flex-wrap items-center gap-2 text-sm">
            <span className="text-muted">Orders from Rs</span>
            <input
              aria-label={`${name}, charge ${i + 1}, orders from Rs`}
              inputMode="numeric"
              value={c.from}
              disabled={i === 0 && c.from === "0"}
              onChange={(e) => setCharge(c.key, { from: e.target.value })}
              className={`${inputStyle} w-24`}
            />
            <span className="text-muted">pay Rs</span>
            <input
              aria-label={`${name}, charge ${i + 1}, delivery charge in Rs`}
              inputMode="numeric"
              value={c.fee}
              onChange={(e) => setCharge(c.key, { fee: e.target.value })}
              className={`${inputStyle} w-24`}
            />
            <span className="text-muted">for delivery</span>
            {d.charges.length > 1 && i > 0 && (
              <button
                type="button"
                aria-label={`Remove charge ${i + 1} for ${name}`}
                onClick={() => onChange({ charges: d.charges.filter((x) => x.key !== c.key) })}
                className={`${iconButton} hover:text-danger!`}
              >
                <Trash2 size={16} aria-hidden />
              </button>
            )}
          </div>
        ))}
        <button
          type="button"
          onClick={() => onChange({ charges: [...d.charges, { key: ++nextKey, from: "", fee: "" }] })}
          className="min-h-11 text-sm font-semibold text-primary underline"
        >
          Add a different charge for larger orders
        </button>
      </div>
    </fieldset>
  );
}
