"use client";

import { AlertTriangle, Bell, Check, RotateCw, X } from "lucide-react";
import type { ReactNode, SelectHTMLAttributes } from "react";
import { button } from "@/components/ui/button";
import { dismissNotice, useNotices } from "@/lib/admin/client";
import { stageOf, statusNames } from "@/lib/admin/order-stage";
import type { StaffOrder } from "@/lib/admin/types";

export function PageHead({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
      <h1 className="font-display text-4xl font-bold uppercase">{title}</h1>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </div>
  );
}

export function Panel({
  id,
  title,
  note,
  action,
  children,
}: {
  id?: string;
  title: string;
  note?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section id={id} aria-label={title} className="scroll-mt-24 rounded-md border border-border bg-surface">
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-border px-5 py-4">
        <div>
          <h2 className="text-lg font-bold">{title}</h2>
          {note && <p className="mt-0.5 max-w-[65ch] text-sm text-muted">{note}</p>}
        </div>
        {action}
      </header>
      <div className="p-5">{children}</div>
    </section>
  );
}

export function Loading({ label = "Loading…" }: { label?: string }) {
  return (
    <p role="status" className="py-16 text-center text-muted">
      {label}
    </p>
  );
}

export function Failed({ message, retry }: { message: string; retry: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-center gap-4 py-16 text-center">
      <p className="max-w-[48ch] text-muted">{message}</p>
      <button type="button" onClick={retry} className={button("outline", "sm")}>
        <RotateCw size={16} aria-hidden />
        Try again
      </button>
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="px-4 py-12 text-center text-muted">{children}</p>;
}

export function Switch({
  checked,
  onChange,
  label,
  showLabel = false,
  disabled,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  showLabel?: boolean;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={showLabel ? undefined : label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="group inline-flex min-h-11 min-w-11 items-center justify-center gap-3 text-left font-semibold disabled:cursor-not-allowed disabled:opacity-50"
    >
      <span
        aria-hidden
        className="relative h-6 w-11 shrink-0 rounded-full border border-control bg-background transition-colors group-aria-checked:border-primary group-aria-checked:bg-primary"
      >
        <span className="absolute top-0.5 left-0.5 size-4.5 rounded-full bg-muted transition-[translate,background-color] duration-150 group-aria-checked:translate-x-5 group-aria-checked:bg-background" />
      </span>
      {showLabel && label}
    </button>
  );
}

export const inputStyle =
  "min-h-11 rounded-sm border border-control bg-background px-3 text-base placeholder:text-muted disabled:opacity-50";

export function Select({
  label,
  className = "",
  ...select
}: { label: string } & SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...select} aria-label={label} className={`${inputStyle} pr-8 ${className}`} />;
}

/** One choice out of a few, shown side by side. */
export function Segments<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: { id: T; label: ReactNode }[];
  value: T;
  onChange: (next: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className="inline-flex rounded-sm border border-control p-0.5">
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          aria-pressed={value === o.id}
          onClick={() => onChange(o.id)}
          className="inline-flex min-h-10 items-center gap-2 rounded-sm px-3 text-sm font-semibold whitespace-nowrap text-muted transition-colors hover:text-foreground aria-pressed:bg-foreground aria-pressed:text-background"
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

const badge = "inline-flex items-center rounded-sm border px-2 py-0.5 text-xs font-bold whitespace-nowrap";
const badgeColors = {
  strong: "border-primary bg-primary text-background",
  gold: "border-primary text-primary",
  good: "border-success text-success",
  bad: "border-danger text-danger",
  plain: "border-control text-muted",
};

export function Badge({ tone = "plain", children }: { tone?: keyof typeof badgeColors; children: ReactNode }) {
  return <span className={`${badge} ${badgeColors[tone]}`}>{children}</span>;
}

export function StatusBadge({ order }: { order: Pick<StaffOrder, "status"> }) {
  const stage = stageOf(order);
  const tone =
    stage === "new"
      ? "strong"
      : stage === "ready"
        ? "good"
        : stage !== "done"
          ? "gold"
          : order.status === "COMPLETED"
            ? "plain"
            : "bad";
  return <Badge tone={tone}>{statusNames[order.status]}</Badge>;
}

/** Results of what someone just did. */
export function Notices() {
  const notices = useNotices();
  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-4 bottom-4 z-50 flex flex-col items-center gap-2 sm:inset-x-auto sm:right-6 sm:bottom-6 sm:items-end"
    >
      {notices.map((n) => (
        <div
          key={n.id}
          className={`rise pointer-events-auto flex max-w-md items-center gap-3 rounded-sm border bg-surface py-1 pr-1 pl-4 font-semibold ${n.tone === "bad" ? "border-danger" : "border-control"}`}
        >
          {n.tone === "bad" ? (
            <AlertTriangle size={18} className="shrink-0 text-danger" aria-hidden />
          ) : n.action ? (
            <Bell size={18} className="shrink-0 text-primary" aria-hidden />
          ) : (
            <Check size={18} className="shrink-0 text-success" aria-hidden />
          )}
          <span>
            {/* Whole words only, so an order number never splits at its hyphen. */}
            {n.action
              ? n.text.split(" ").map((word, i) => (
                  <span key={i}>
                    {i > 0 && " "}
                    <span className="whitespace-nowrap">{word}</span>
                  </span>
                ))
              : n.text}
          </span>
          {n.action && (
            <button
              type="button"
              onClick={() => {
                n.action?.run();
                dismissNotice(n.id);
              }}
              className={button("primary", "sm", "whitespace-nowrap")}
            >
              {n.action.label}
            </button>
          )}
          <button
            type="button"
            aria-label="Dismiss"
            onClick={() => dismissNotice(n.id)}
            className="inline-flex size-11 shrink-0 items-center justify-center text-muted hover:text-foreground"
          >
            <X size={18} aria-hidden />
          </button>
        </div>
      ))}
    </div>
  );
}
