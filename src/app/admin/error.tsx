"use client";

import { button } from "@/components/ui/button";

export default function AdminError({ reset }: { reset: () => void }) {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-5 p-6 text-center">
      <h1 className="font-display text-4xl font-bold uppercase">This page didn&apos;t load</h1>
      <p className="max-w-[48ch] text-muted">Orders are not affected. If this keeps happening, take orders by phone.</p>
      <button type="button" onClick={reset} className={button()}>
        Try again
      </button>
    </main>
  );
}
