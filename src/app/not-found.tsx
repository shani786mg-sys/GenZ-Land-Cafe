import type { Metadata } from "next";
import { SiteShell } from "@/components/layout/site-shell";
import { NotFoundMessage } from "@/components/ui/not-found-message";

export const metadata: Metadata = { title: "Page not found" };
export const revalidate = 60;

/** For addresses that match no page at all, which skip the customer layout. */
export default function NotFound() {
  return (
    <SiteShell>
      <NotFoundMessage />
    </SiteShell>
  );
}
