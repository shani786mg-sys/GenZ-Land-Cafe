"use client";

import "./globals.css";
import { button } from "@/components/ui/button";
import { site } from "@/config/site";

/** Replaces the whole page when even the layout can't load, e.g. with no database. */
export default function GlobalError({ reset }: { reset: () => void }) {
  return (
    <html lang="en">
      <body className="flex min-h-svh flex-col justify-center">
        <title>{`We'll be right back | ${site.name}`}</title>
        <main className="wrap">
          <h1 className="display-title">We&apos;ll be right back</h1>
          <p className="mt-5 max-w-[56ch] text-lg text-muted">
            {site.name}&apos;s website can&apos;t load right now. To order, call the café.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <button type="button" onClick={reset} className={button("primary", "lg")}>
              Try again
            </button>
            <a href={site.phone.href} className={button("outline", "lg")}>
              {site.phone.display}
            </a>
          </div>
        </main>
      </body>
    </html>
  );
}
