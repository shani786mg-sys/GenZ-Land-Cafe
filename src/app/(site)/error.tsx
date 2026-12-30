"use client";

import { Phone } from "lucide-react";
import { button } from "@/components/ui/button";
import { site } from "@/config/site";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <div className="wrap flex min-h-[60svh] flex-col justify-center py-16">
      <h1 className="display-title max-w-[16ch] text-balance">That didn&apos;t load</h1>
      <p className="mt-5 max-w-[56ch] text-lg text-muted">
        The problem is on our side. Your cart is still saved on this device.
      </p>
      <div className="mt-8 flex flex-wrap gap-3">
        <button type="button" onClick={reset} className={button("primary", "lg")}>
          Try again
        </button>
        <a href={site.phone.href} className={button("outline", "lg")}>
          <Phone size={20} aria-hidden />
          {site.phone.display}
        </a>
      </div>
    </div>
  );
}
