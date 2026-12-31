"use client";

import { ArchiveRestore, Pencil, Plus } from "lucide-react";
import { useState, type ReactNode } from "react";
import { CodeEditor, DealEditor } from "@/components/admin/deal-editor";
import { Badge, Empty, Failed, Loading, PageHead, Segments, Switch } from "@/components/admin/ui";
import { button, iconButton } from "@/components/ui/button";
import { adminApi, failure, notify, useResource } from "@/lib/admin/client";
import { formatMoment } from "@/lib/admin/dates";
import type { AdminDeal, AdminMenu, AdminOffers, AdminPromoCode, OfferStatus } from "@/lib/admin/types";
import { amountOff } from "@/lib/offers";
import { formatPrice } from "@/lib/pricing";

type Tab = "deals" | "codes";
type Show = "all" | "live" | "scheduled" | "stopped" | "archived";
const matches = (show: Show, { status }: { status: OfferStatus }) =>
  show === "all"
    ? status !== "archived"
    : show === "stopped"
      ? status === "off" || status === "ended" || status === "used-up"
      : status === show;

const statuses: Record<OfferStatus, { label: string; tone: "good" | "gold" | "plain" | "bad" }> = {
  live: { label: "Active", tone: "good" },
  scheduled: { label: "Scheduled", tone: "gold" },
  ended: { label: "Ended", tone: "plain" },
  "used-up": { label: "Used up", tone: "plain" },
  off: { label: "Inactive", tone: "plain" },
  archived: { label: "Archived", tone: "plain" },
};

const products = (n: number) => `${n} ${n === 1 ? "product" : "products"}`;
const dates = ({ startsAt, endsAt }: { startsAt: string | null; endsAt: string | null }) =>
  startsAt && endsAt
    ? `${formatMoment(startsAt)} to ${formatMoment(endsAt)}`
    : startsAt
      ? `From ${formatMoment(startsAt)}`
      : endsAt
        ? `Until ${formatMoment(endsAt)}`
        : "No end date";

const terms = (o: AdminDeal | AdminPromoCode) =>
  [
    `${amountOff(o)} ${o.productIds ? products(o.productIds.length) : "the order"}`,
    o.minSubtotal > 0 && `minimum ${formatPrice(o.minSubtotal)}`,
    o.maxDiscount !== null && `up to ${formatPrice(o.maxDiscount)}`,
  ]
    .filter(Boolean)
    .join(", ");

export function DealsManager() {
  const offers = useResource<AdminOffers>("/deals");
  const menu = useResource<AdminMenu>("/menu");
  const [tab, setTab] = useState<Tab>("deals");
  const [show, setShow] = useState<Show>("all");
  const [busy, setBusy] = useState<string | null>(null);
  /** An id, or "new" */
  const [editing, setEditing] = useState<string | null>(null);

  const { data } = offers;
  if (!data || !menu.data) {
    const error = offers.error ?? menu.error;
    const retry = () => {
      offers.reload();
      menu.reload();
    };
    return (
      <>
        <PageHead title="Deals & Promotions" />
        {error ? <Failed message={error} retry={retry} /> : <Loading />}
      </>
    );
  }

  const put = <T extends { id: string }>(list: T[], next: T) =>
    list.some((x) => x.id === next.id) ? list.map((x) => (x.id === next.id ? next : x)) : [next, ...list];
  const saveDeal = (deal: AdminDeal) => offers.set({ ...data, deals: put(data.deals, deal) });
  const saveCode = (code: AdminPromoCode) => offers.set({ ...data, codes: put(data.codes, code) });

  const send = async (id: string, name: string, body: { active: boolean } | { archived: false }) => {
    setBusy(id);
    const path = tab === "deals" ? `/deals/${id}` : `/promo-codes/${id}`;
    const result = await adminApi<AdminDeal | AdminPromoCode>(path, { method: "PATCH", body });
    setBusy(null);
    if (!result.ok) return notify(failure(result), "bad");
    if ("code" in result.data) saveCode(result.data);
    else saveDeal(result.data);
    notify("archived" in body ? `${name} is restored, switched off.` : `${name} is ${body.active ? "on" : "off"}.`);
  };

  const all: (AdminDeal | AdminPromoCode)[] = tab === "deals" ? data.deals : data.codes;
  const list = all.filter((o) => matches(show, o));
  const segment = (id: Show, label: string) => ({ id, label: `${label} (${all.filter((o) => matches(id, o)).length})` });
  const close = () => setEditing(null);

  return (
    <>
      <PageHead title="Deals & Promotions">
        <button type="button" onClick={() => setEditing("new")} className={button("primary", "sm")}>
          <Plus size={18} aria-hidden />
          {tab === "deals" ? "Add deal" : "Add promo code"}
        </button>
      </PageHead>
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <Segments<Tab>
          label="Deals or promo codes"
          value={tab}
          onChange={(next) => {
            setTab(next);
            setShow("all");
          }}
          options={[
            { id: "deals", label: "Deals" },
            { id: "codes", label: "Promo codes" },
          ]}
        />
        <div className="max-w-full overflow-x-auto">
          <Segments<Show>
            label="Show"
            value={show}
            onChange={setShow}
            options={[
              segment("all", "All"),
              segment("live", "Active"),
              segment("scheduled", "Scheduled"),
              segment("stopped", "Not running"),
              segment("archived", "Archived"),
            ]}
          />
        </div>
      </div>
      <p className="mb-5 max-w-[70ch] text-sm text-muted">
        Offers never add up. An order gets whichever one saves the customer the most.
      </p>

      <div className="rounded-md border border-border bg-surface">
        {list.length === 0 ? (
          <Empty>
            {all.length > 0
              ? "Nothing here."
              : tab === "deals"
                ? "No deals yet. Customers see none until you add one and switch it on."
                : "No promo codes yet. The checkout shows a code field once one is active."}
          </Empty>
        ) : (
          <ul className="divide-y divide-border">
            {list.map((o) => {
              const name = "code" in o ? o.code : o.title;
              return (
                <Row
                  key={o.id}
                  name={name}
                  status={o.status}
                  image={"image" in o ? o.image : undefined}
                  problem={"problem" in o && o.status === "live" ? o.problem : null}
                  actions={
                    o.status === "archived" ? (
                      <button
                        type="button"
                        disabled={busy !== null}
                        onClick={() => void send(o.id, name, { archived: false })}
                        className={button("outline", "sm")}
                      >
                        <ArchiveRestore size={18} aria-hidden />
                        Restore
                      </button>
                    ) : (
                      <>
                        <Switch
                          label={`${name} active`}
                          checked={o.active}
                          disabled={busy !== null}
                          onChange={(active) => void send(o.id, name, { active })}
                        />
                        <button type="button" aria-label={`Edit ${name}`} onClick={() => setEditing(o.id)} className={iconButton}>
                          <Pencil size={18} aria-hidden />
                        </button>
                      </>
                    )
                  }
                >
                  {"items" in o && o.kind === "combo" ? (
                    <p>
                      <span className="price text-foreground">{formatPrice(o.price ?? 0)}</span> instead of{" "}
                      {formatPrice(o.regularPrice ?? 0)}: {o.items.map((i) => `${i.quantity} × ${i.name}`).join(", ")}
                    </p>
                  ) : (
                    <p>{terms(o)}</p>
                  )}
                  <p>
                    {dates(o)}
                    {"usedCount" in o &&
                      `. Used ${o.usedCount}${o.usageLimit === null ? "" : ` of ${o.usageLimit}`} ${o.usageLimit === null && o.usedCount === 1 ? "time" : "times"}`}
                    {"perCustomerLimit" in o && o.perCustomerLimit !== null && `, ${o.perCustomerLimit} per customer`}
                  </p>
                </Row>
              );
            })}
          </ul>
        )}
      </div>

      {editing && tab === "deals" && (
        <DealEditor
          key={editing}
          deal={data.deals.find((d) => d.id === editing) ?? null}
          menu={menu.data}
          onChange={saveDeal}
          onClose={close}
        />
      )}
      {editing && tab === "codes" && (
        <CodeEditor
          key={editing}
          promo={data.codes.find((c) => c.id === editing) ?? null}
          menu={menu.data}
          onChange={saveCode}
          onClose={close}
        />
      )}
    </>
  );
}

function Row({
  name,
  status,
  image,
  problem,
  actions,
  children,
}: {
  name: string;
  status: OfferStatus;
  /** undefined for codes, which have no photo */
  image?: string | null;
  problem: string | null;
  actions: ReactNode;
  children: ReactNode;
}) {
  const { label, tone } = statuses[status];
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2 p-4 sm:flex-nowrap">
      {image !== undefined && (
        <div className="flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-sm border border-border bg-background text-center text-xs text-muted">
          {image ? (
            // One of our own files, already small.
            // eslint-disable-next-line @next/next/no-img-element
            <img src={image} alt="" className="size-full object-contain" />
          ) : (
            "No photo"
          )}
        </div>
      )}
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <h2 className="font-bold break-words">{name}</h2>
          <Badge tone={tone}>{label}</Badge>
        </div>
        <div className="mt-1 text-sm text-muted">{children}</div>
        {problem && <p className="mt-1 text-sm font-semibold text-danger">Customers can&apos;t use this now. {problem}</p>}
      </div>
      <div className="flex shrink-0 items-center gap-1 max-sm:ml-auto">{actions}</div>
    </li>
  );
}
