import type { ReactNode } from "react";
import { Logo } from "@/components/ui/logo";

export function AuthCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main id="main" className="flex flex-1 flex-col items-center justify-center px-4 py-12">
      <Logo className="h-24" eager />
      <div className="mt-8 w-full max-w-sm rounded-md border border-border bg-surface p-6">
        <h1 className="font-display mb-6 text-3xl font-bold uppercase">{title}</h1>
        {children}
      </div>
    </main>
  );
}
