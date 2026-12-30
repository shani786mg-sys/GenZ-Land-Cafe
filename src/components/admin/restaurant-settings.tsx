"use client";

import { Check, CircleDashed, Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { OrderingControls } from "@/components/admin/ordering-control";
import { Failed, inputStyle, Loading, PageHead, Panel } from "@/components/admin/ui";
import { parseMinutes, useSettings, type SaveSettings } from "@/components/admin/use-settings";
import { TextArea } from "@/components/checkout/field";
import { button, iconButton } from "@/components/ui/button";
import type { RestaurantConfig, Settings } from "@/lib/admin/types";
import { dayNames, type Shift } from "@/lib/hours";

export function RestaurantSettings() {
  const { data, error, reload, save, saving, version } = useSettings();
  if (!data)
    return (
      <>
        <PageHead title="Restaurant Settings" />
        {error ? <Failed message={error} retry={reload} /> : <Loading />}
      </>
    );
  const form = { save, saving };
  return (
    <>
      <PageHead title="Restaurant Settings" />
      <div className="grid items-start gap-6 xl:grid-cols-[1fr_24rem]">
        <div className="min-w-0 space-y-6 max-xl:order-2">
          <Hours key={`hours-${version}`} hours={data.config.hours} {...form} />
          <Preparation key={`prep-${version}`} service={data.config.service} {...form} />
          <Policies key={`policies-${version}`} policies={data.config.policies} {...form} />
          <Privacy key={`privacy-${version}`} policies={data.config.policies} {...form} />
        </div>
        <div className="space-y-6">
          <Checklist items={data.checklist} />
          <Panel title="Online ordering">
            <OrderingControls />
          </Panel>
        </div>
      </div>
    </>
  );
}

function Checklist({ items }: { items: Settings["checklist"] }) {
  const groups = [
    { title: "Needed before ordering can open", list: items.filter((i) => i.required) },
    { title: "Recommended", list: items.filter((i) => !i.required) },
  ];
  const done = items.filter((i) => i.done).length;
  return (
    <Panel title="Setup checklist" note={`${done} of ${items.length} done`}>
      <div className="space-y-5">
        {groups.map((g) => (
          <div key={g.title}>
            <h3 className="text-sm font-bold text-muted">{g.title}</h3>
            <ul className="mt-1">
              {g.list.map((i) => (
                <li key={i.label} className="flex min-h-10 items-center gap-3">
                  {i.done ? (
                    <Check size={18} className="shrink-0 text-success" aria-label="Done" />
                  ) : (
                    <CircleDashed size={18} className="shrink-0 text-primary" aria-label="Missing" />
                  )}
                  {i.done || !i.href ? (
                    <span className={i.done ? "text-muted" : ""}>{i.label}</span>
                  ) : (
                    <Link href={i.href} className="font-semibold underline decoration-control underline-offset-4 hover:text-primary">
                      {i.label}
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </Panel>
  );
}

interface FormProps {
  save: SaveSettings;
  saving: boolean;
}

function SaveRow({ dirty, saving, error, onSave, label = "Save" }: { dirty: boolean; saving: boolean; error: string | null; onSave: () => void; label?: string }) {
  return (
    <div className="mt-5">
      <div className="flex items-center gap-3">
        <button type="button" disabled={!dirty || saving} onClick={onSave} className={button("primary", "sm")}>
          {saving ? "Saving…" : label}
        </button>
        {dirty && !error && <span className="text-sm text-primary">Not saved yet</span>}
      </div>
      {error && <p role="alert" className="mt-3 text-danger">{error}</p>}
    </div>
  );
}

const toTime = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const fromTime = (t: string) => {
  const match = /^(\d{2}):(\d{2})$/.exec(t);
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
};
interface ShiftDraft {
  key: number;
  day: number;
  opens: string;
  closes: string;
}
let nextKey = 0;
/** Monday first, the way the week is read here */
const week = [1, 2, 3, 4, 5, 6, 0];

function Hours({ hours, save, saving }: { hours: Shift[] } & FormProps) {
  const [shifts, setShifts] = useState<ShiftDraft[]>(() =>
    hours.map((h) => ({ key: ++nextKey, day: h.day, opens: toTime(h.opensAt), closes: toTime(h.closesAt) })),
  );
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const edit = (next: ShiftDraft[]) => {
    setShifts(next);
    setDirty(true);
    setError(null);
  };

  const submit = async () => {
    const parsed: Shift[] = [];
    for (const s of shifts) {
      const opensAt = fromTime(s.opens);
      const closesAt = fromTime(s.closes);
      if (opensAt === null || closesAt === null) return setError(`Enter both times for ${dayNames[s.day]}.`);
      parsed.push({ day: s.day, opensAt, closesAt });
    }
    setError(await save({ hours: parsed }, "Opening hours saved."));
  };

  return (
    <Panel id="hours" title="Opening hours" note="Online orders are only taken during these times. A day without times is closed.">
      <ul className="divide-y divide-border">
        {week.map((day) => {
          const list = shifts.filter((s) => s.day === day);
          const name = dayNames[day] ?? "";
          return (
            <li key={day} className="grid gap-x-4 gap-y-1 py-3 sm:grid-cols-[7rem_1fr]">
              <div className="flex items-center justify-between sm:items-start sm:pt-2.5">
                <span className="font-semibold">{name}</span>
              </div>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                {list.length === 0 && <span className="text-muted">Closed</span>}
                {list.map((s, i) => {
                  const o = fromTime(s.opens);
                  const c = fromTime(s.closes);
                  const set = (part: Partial<ShiftDraft>) => edit(shifts.map((x) => (x.key === s.key ? { ...x, ...part } : x)));
                  return (
                    <div key={s.key} className="flex flex-wrap items-center gap-2">
                      <input type="time" aria-label={`${name} opens${i > 0 ? `, time ${i + 1}` : ""}`} value={s.opens} onChange={(e) => set({ opens: e.target.value })} className={inputStyle} />
                      <span className="text-muted">to</span>
                      <input type="time" aria-label={`${name} closes${i > 0 ? `, time ${i + 1}` : ""}`} value={s.closes} onChange={(e) => set({ closes: e.target.value })} className={inputStyle} />
                      <button type="button" aria-label={`Remove these ${name} hours`} onClick={() => edit(shifts.filter((x) => x.key !== s.key))} className={`${iconButton} hover:text-danger!`}>
                        <Trash2 size={16} aria-hidden />
                      </button>
                      {o !== null && c !== null && c <= o && (
                        <span className="text-sm text-muted">{c === o ? "Open 24 hours" : "Closes the next day"}</span>
                      )}
                    </div>
                  );
                })}
                <button
                  type="button"
                  aria-label={`Add hours on ${name}`}
                  onClick={() => edit([...shifts, { key: ++nextKey, day, opens: "", closes: "" }])}
                  className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-primary"
                >
                  <Plus size={16} aria-hidden />
                  Add
                </button>
                {list.length > 0 && (
                  <button
                    type="button"
                    aria-label={`Use ${name}'s hours every day`}
                    onClick={() => edit(week.flatMap((d) => list.map((s) => ({ ...s, key: ++nextKey, day: d }))))}
                    className="min-h-11 text-sm font-semibold text-muted underline hover:text-foreground"
                  >
                    Use every day
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      <SaveRow dirty={dirty} saving={saving} error={error} onSave={() => void submit()} label="Save hours" />
    </Panel>
  );
}

function Preparation({ service, save, saving }: { service: RestaurantConfig["service"] } & FormProps) {
  const [minutes, setMinutes] = useState(service.preparationMinutes === null ? "" : String(service.preparationMinutes));
  const [error, setError] = useState<string | null>(null);
  const parsed = parseMinutes(minutes);
  const submit = async () => {
    if (parsed === undefined) return setError("Enter whole minutes, up to 600.");
    setError(await save({ service: { ...service, preparationMinutes: parsed } }, "Preparation time saved."));
  };
  return (
    <Panel
      id="preparation"
      title="Preparation time"
      note="Added to the area's travel time for the estimate customers see. The kitchen timer turns red after it. Leave it empty to promise nothing."
    >
      <label className="flex items-center gap-3">
        <input
          inputMode="numeric"
          aria-label="Preparation time in minutes"
          value={minutes}
          onChange={(e) => {
            setMinutes(e.target.value);
            setError(null);
          }}
          className={`${inputStyle} w-24`}
        />
        minutes
      </label>
      <SaveRow dirty={parsed !== service.preparationMinutes} saving={saving} error={error} onSave={() => void submit()} />
    </Panel>
  );
}

function Policies({ policies, save, saving }: { policies: RestaurantConfig["policies"] } & FormProps) {
  const [cancellation, setCancellation] = useState(policies.cancellationPolicy ?? "");
  const [refund, setRefund] = useState(policies.refundPolicy ?? "");
  const [error, setError] = useState<string | null>(null);
  const dirty = cancellation.trim() !== (policies.cancellationPolicy ?? "") || refund.trim() !== (policies.refundPolicy ?? "");
  return (
    <Panel
      id="policies"
      title="Cancellation and refunds"
      note="Published on the Terms page exactly as written. While empty, that page says the café hasn't published them."
    >
      <div className="space-y-5">
        <TextArea id="cancellation" label="Cancellation policy" rows={4} maxLength={3000} value={cancellation} onChange={(e) => setCancellation(e.target.value)} />
        <TextArea id="refund" label="Refund policy" rows={4} maxLength={3000} value={refund} onChange={(e) => setRefund(e.target.value)} />
      </div>
      <SaveRow
        dirty={dirty}
        saving={saving}
        error={error}
        label="Publish"
        onSave={() =>
          void save(
            { policies: { ...policies, cancellationPolicy: cancellation, refundPolicy: refund } },
            "Policies published.",
          ).then(setError)
        }
      />
    </Panel>
  );
}

function Privacy({ policies, save, saving }: { policies: RestaurantConfig["policies"] } & FormProps) {
  const [days, setDays] = useState(policies.retentionDays === null ? "" : String(policies.retentionDays));
  const [error, setError] = useState<string | null>(null);
  const clean = days.trim();
  const parsed = clean === "" ? null : /^\d{1,4}$/.test(clean) ? Number(clean) : undefined;

  const submit = async () => {
    if (parsed === undefined || (parsed !== null && (parsed < 7 || parsed > 3650)))
      return setError("Enter 7 to 3650 days, or leave it empty to keep details.");
    if (
      parsed !== null &&
      !window.confirm(
        `Permanently remove names, numbers, addresses and notes from finished orders older than ${parsed} days? This starts today, runs every day and can't be undone.`,
      )
    )
      return;
    setError(await save({ policies: { ...policies, retentionDays: parsed } }, "Privacy setting saved."));
  };
  return (
    <Panel
      id="privacy"
      title="Customer details"
      note="After this many days, names, numbers, addresses and notes are permanently removed from finished orders. Items and amounts stay, so reports don't change. Leave it empty to keep everything."
    >
      <label className="flex items-center gap-3">
        <input
          inputMode="numeric"
          aria-label="Days to keep customer details"
          value={days}
          onChange={(e) => {
            setDays(e.target.value);
            setError(null);
          }}
          className={`${inputStyle} w-24`}
        />
        days
      </label>
      <SaveRow dirty={parsed !== policies.retentionDays} saving={saving} error={error} onSave={() => void submit()} />
    </Panel>
  );
}
