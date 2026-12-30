"use client";

import { ArrowUpRight, Phone } from "lucide-react";
import Link from "next/link";
import { button } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { mainNav, site } from "@/config/site";
import { closeOverlay } from "@/lib/overlays";

const secondary = [
  { label: "Track order", href: "/track-order" },
  { label: "Account", href: "/account" },
];

export function MobileNav() {
  return (
    <Sheet title="Navigation" side="full" onClose={closeOverlay}>
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-5">
        <nav aria-label="Mobile">
          <ul className="divide-y divide-border">
            {mainNav.map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  onClick={closeOverlay}
                  className="font-display flex min-h-16 items-center justify-between text-4xl font-extrabold uppercase hover:text-primary"
                >
                  {item.label}
                  <ArrowUpRight size={24} className="text-control" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
          <ul className="mt-4 flex gap-6">
            {secondary.map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  onClick={closeOverlay}
                  className="inline-flex min-h-11 items-center font-semibold text-muted hover:text-foreground"
                >
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <div className="pb-safe mt-auto pt-8">
          <a href={site.phone.href} className={button("outline", "lg", "w-full")}>
            <Phone size={20} aria-hidden />
            {site.phone.display}
          </a>
        </div>
      </div>
    </Sheet>
  );
}
