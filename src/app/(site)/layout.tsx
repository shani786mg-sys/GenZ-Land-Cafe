import type { ReactNode } from "react";
import { SiteShell } from "@/components/layout/site-shell";

/** Pages are rebuilt in the background at most once a minute. Checkout reads live data. */
export const revalidate = 60;

export default function SiteLayout({ children }: { children: ReactNode }) {
  return <SiteShell>{children}</SiteShell>;
}
