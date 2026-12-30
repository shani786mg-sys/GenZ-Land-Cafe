"use client";

import {
  BarChart3, Bike, ChefHat, ChevronsLeft, ClipboardList, LayoutDashboard, LayoutGrid, Menu as MenuIcon,
  Radio, Settings, Users, UtensilsCrossed, WifiOff, type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import { AccountMenu } from "@/components/admin/account-menu";
import { useCan } from "@/components/admin/admin-context";
import { AlertsMenu, SoundButton } from "@/components/admin/alerts-menu";
import { OrderPanel } from "@/components/admin/order-panel";
import { OrderingStatus } from "@/components/admin/ordering-control";
import { Notices } from "@/components/admin/ui";
import { iconButton } from "@/components/ui/button";
import { Logo } from "@/components/ui/logo";
import { Sheet } from "@/components/ui/sheet";
import { refreshLive, useLive } from "@/lib/admin/live";
import { adminPages, type AdminHref } from "@/lib/admin/nav";
import { createStore } from "@/lib/store";

const icons: Record<AdminHref, LucideIcon> = {
  "/admin": LayoutDashboard,
  "/admin/live": Radio,
  "/admin/orders": ClipboardList,
  "/admin/kitchen": ChefHat,
  "/admin/menu": UtensilsCrossed,
  "/admin/categories": LayoutGrid,
  "/admin/delivery": Bike,
  "/admin/settings": Settings,
  "/admin/staff": Users,
  "/admin/reports": BarChart3,
};

const collapsed = createStore(false, { key: "genz-admin-collapsed", parse: (raw) => raw === true });

function NavLinks({ narrow = false, onNavigate }: { narrow?: boolean; onNavigate?: () => void }) {
  const pathname = usePathname();
  const can = useCan();
  const waiting = useLive().orders.filter((o) => o.status === "RECEIVED").length;
  return (
    <ul className="space-y-1">
      {adminPages
        .filter((p) => can(p.permission))
        .map((p) => {
          const Icon = icons[p.href];
          const badge = p.href === "/admin/live" && waiting > 0 ? waiting : null;
          return (
            <li key={p.href}>
              <Link
                href={p.href}
                onClick={onNavigate}
                aria-current={pathname === p.href ? "page" : undefined}
                title={narrow ? p.label : undefined}
                className={`relative flex min-h-11 items-center gap-3 rounded-sm font-semibold text-muted transition-colors hover:bg-foreground/5 hover:text-foreground aria-[current]:bg-primary aria-[current]:text-background ${narrow ? "justify-center" : "px-3"}`}
              >
                <Icon size={20} className="shrink-0" aria-hidden />
                <span className={narrow ? "sr-only" : "truncate"}>{p.label}</span>
                {badge && (
                  <span
                    className={`rounded-full bg-primary px-1.5 text-center text-xs leading-5 font-extrabold text-background in-aria-[current]:bg-background in-aria-[current]:text-primary ${narrow ? "absolute top-0 right-0.5" : "ml-auto min-w-5"}`}
                  >
                    {badge}
                    <span className="sr-only"> new</span>
                  </span>
                )}
              </Link>
            </li>
          );
        })}
    </ul>
  );
}

/** Stays until updates arrive again, so nobody trusts an old screen. */
export function ConnectionWarning() {
  const { lost } = useLive();
  if (!lost) return null;
  return (
    <div role="alert" className="flex flex-wrap items-center justify-center gap-x-4 bg-danger px-4 py-1 font-semibold text-background">
      <span className="inline-flex items-center gap-2 py-2">
        <WifiOff size={18} aria-hidden />
        Not connected. New orders may be missing from this screen.
      </span>
      <button type="button" onClick={() => void refreshLive()} className="min-h-11 px-2 underline">
        Try now
      </button>
    </div>
  );
}

export function PortalShell({ children }: { children: ReactNode }) {
  const narrow = collapsed.use();
  const [menuOpen, setMenuOpen] = useState(false);
  return (
    <div className="flex min-h-svh flex-1">
      <aside
        className={`sticky top-0 hidden h-svh shrink-0 flex-col border-r border-border bg-surface transition-[width] duration-200 lg:flex ${narrow ? "w-17" : "w-60"}`}
      >
        <Link href="/admin" className="flex h-16 shrink-0 items-center justify-center border-b border-border px-2">
          <Logo className={narrow ? "h-9" : "h-12"} eager />
        </Link>
        <nav aria-label="Staff portal" className="flex-1 overflow-y-auto p-3">
          <NavLinks narrow={narrow} />
        </nav>
        <button
          type="button"
          onClick={() => collapsed.set(!narrow)}
          aria-label={narrow ? "Widen the sidebar" : "Narrow the sidebar"}
          className="flex min-h-12 items-center justify-center gap-2 border-t border-border text-sm font-semibold text-muted hover:text-foreground"
        >
          <ChevronsLeft size={18} className={narrow ? "rotate-180" : ""} aria-hidden />
          {!narrow && "Collapse"}
        </button>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <div className="sticky top-0 z-30">
          <ConnectionWarning />
          <header className="flex h-16 items-center justify-between gap-2 border-b border-border bg-background px-3 sm:px-6">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setMenuOpen(true)}
                aria-haspopup="dialog"
                aria-label="Open the menu"
                className={`${iconButton} lg:hidden`}
              >
                <MenuIcon size={24} aria-hidden />
              </button>
              <OrderingStatus />
            </div>
            <div className="flex items-center gap-1">
              <SoundButton />
              <AlertsMenu />
              <AccountMenu />
            </div>
          </header>
        </div>
        <main id="main" className="min-w-0 flex-1 px-4 py-6 sm:px-6 lg:py-8">
          {children}
        </main>
      </div>

      {menuOpen && (
        <Sheet title="Staff portal" side="full" onClose={() => setMenuOpen(false)}>
          <nav aria-label="Staff portal" className="overflow-y-auto p-3">
            <NavLinks onNavigate={() => setMenuOpen(false)} />
          </nav>
        </Sheet>
      )}
      <OrderPanel />
      <Notices />
    </div>
  );
}
