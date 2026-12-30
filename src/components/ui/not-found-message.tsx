import { StatusPage } from "@/components/ui/status-page";

export function NotFoundMessage() {
  return (
    <StatusPage title="That page isn't on the menu">
      <p>The link may be old or mistyped.</p>
    </StatusPage>
  );
}
