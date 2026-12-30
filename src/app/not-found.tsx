import type { Metadata } from "next";
import { StatusPage } from "@/components/ui/status-page";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <StatusPage title="That page isn't on the menu">
      <p>The link may be old or mistyped.</p>
    </StatusPage>
  );
}
