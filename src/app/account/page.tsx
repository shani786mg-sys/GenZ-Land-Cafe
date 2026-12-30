import type { Metadata } from "next";
import { StatusPage } from "@/components/ui/status-page";
import { pageMetadata } from "@/lib/metadata";

export const metadata: Metadata = pageMetadata({
  title: "Account",
  description: "Customer accounts at GenZ Land Café.",
  path: "/account",
  index: false,
});

export default function AccountPage() {
  return (
    <StatusPage title="Accounts aren't open yet">
      <p>You don&apos;t need one. Browse the menu and build your cart as a guest.</p>
    </StatusPage>
  );
}
