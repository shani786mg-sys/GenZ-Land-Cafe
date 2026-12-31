"use client";

import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { useCan } from "@/components/admin/admin-context";
import { PageHead } from "@/components/admin/ui";
import type { PermissionKey } from "@/lib/admin/types";

interface Shortcut {
  href: string;
  label: string;
  note: string;
  permission: PermissionKey;
}

/** A section that has its place in the menu but no tools yet. Says so plainly. */
export function NextSection({ title, plan, shortcuts }: { title: string; plan: string; shortcuts: Shortcut[] }) {
  const can = useCan();
  const open = shortcuts.filter((s) => can(s.permission));
  return (
    <>
      <PageHead title={title} />
      <div className="max-w-3xl rounded-md border border-border bg-surface">
        <div className="px-5 py-8 sm:px-8">
          <h2 className="text-lg font-bold">This section isn&apos;t built yet</h2>
          <p className="mt-2 max-w-[60ch] text-muted">{plan}</p>
        </div>
        {open.length > 0 && (
          <div className="border-t border-border">
            <h3 className="px-5 pt-5 pb-1 text-sm font-bold text-muted sm:px-8">What you can use today</h3>
            <ul className="divide-y divide-border">
              {open.map((s) => (
                <li key={s.href}>
                  <Link href={s.href} className="group flex min-h-16 items-center justify-between gap-4 px-5 py-3 hover:bg-foreground/3 sm:px-8">
                    <span>
                      <span className="block font-semibold group-hover:text-primary">{s.label}</span>
                      <span className="block text-sm text-muted">{s.note}</span>
                    </span>
                    <ArrowRight size={18} className="shrink-0 text-muted group-hover:text-primary" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </>
  );
}
