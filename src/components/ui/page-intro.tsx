import type { ReactNode } from "react";

export function PageIntro({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="wrap pt-10 pb-8 lg:pt-16 lg:pb-12">
      <h1 className="display-title text-balance">{title}</h1>
      {children && <div className="mt-4 max-w-[60ch] text-lg text-muted">{children}</div>}
    </div>
  );
}
