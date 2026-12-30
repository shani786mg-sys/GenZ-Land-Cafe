"use client";

import { Bike, ChevronDown, Menu, ShoppingBag, Store, User } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { iconButton } from "@/components/ui/button";
import { Logo } from "@/components/ui/logo";
import { Ticker } from "@/components/ui/ticker";
import { mainNav } from "@/config/site";
import { useArrivedCart } from "@/lib/add-to-cart";
import { useCart } from "@/lib/cart";
import { openOverlay } from "@/lib/overlays";
import { usePreferences } from "@/lib/preferences";

function ModeButton() {
  const { mode } = usePreferences();
  const Icon = mode === "pickup" ? Store : Bike;
  const label = mode === "pickup" ? "Pickup" : "Delivery";
  return (
    <button
      type="button"
      onClick={() => openOverlay({ type: "preferences" })}
      aria-haspopup="dialog"
      aria-label={`${label}. Change delivery or pickup`}
      className="inline-flex min-h-11 items-center gap-2 rounded-sm border border-control px-3 text-sm font-semibold transition-colors hover:border-foreground"
    >
      <Icon size={18} className="text-primary" aria-hidden />
      {label}
      <ChevronDown size={16} className="text-muted max-[22.5rem]:hidden" aria-hidden />
    </button>
  );
}

function CartButton() {
  const { count } = useCart();
  // Ticks over as each GZ mark lands. The label below always has the real count.
  const { count: arrived } = useArrivedCart();
  return (
    <button
      type="button"
      onClick={() => openOverlay({ type: "cart" })}
      aria-haspopup="dialog"
      aria-label={`Cart, ${count} ${count === 1 ? "item" : "items"}`}
      className={iconButton}
      data-cart-target="header"
    >
      <span data-cart-icon className="relative flex size-11 items-center justify-center" aria-hidden>
        <span data-cart-ring className="cart-ring rounded-full" />
        <ShoppingBag size={24} />
        <span className="cart-badge" data-show={arrived > 0 || undefined}>
          <Ticker value={arrived} />
        </span>
      </span>
    </button>
  );
}

export function SiteHeader() {
  const pathname = usePathname();

  return (
    <header className="sticky top-0 z-30 h-(--header-h) border-b border-border bg-background">
      <div className="wrap flex h-full items-center justify-between gap-4 lg:grid lg:grid-cols-[1fr_auto_1fr]">
        <Link href="/" className="shrink-0 justify-self-start">
          <Logo className="h-12 lg:h-16" eager />
        </Link>

        <nav aria-label="Main" className="hidden lg:block">
          <ul className="flex items-center gap-1">
            {mainNav.map((item) => {
              const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className="relative inline-flex h-11 items-center px-4 font-semibold text-muted transition-colors hover:text-foreground aria-[current]:text-foreground aria-[current]:after:absolute aria-[current]:after:inset-x-4 aria-[current]:after:bottom-1 aria-[current]:after:h-0.5 aria-[current]:after:bg-primary"
                  >
                    {item.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="flex items-center gap-1 justify-self-end sm:gap-2">
          <ModeButton />
          <Link href="/account" aria-label="Account" className={`${iconButton} max-lg:hidden`}>
            <User size={24} aria-hidden />
          </Link>
          <CartButton />
          <button
            type="button"
            onClick={() => openOverlay({ type: "nav" })}
            aria-haspopup="dialog"
            aria-label="Open navigation"
            className={`${iconButton} -mr-2 lg:hidden`}
          >
            <Menu size={26} aria-hidden />
          </button>
        </div>
      </div>
    </header>
  );
}
