"use client";

import { useAnnouncement } from "@/lib/overlays";

/** Rendered on the page and inside each dialog, because a dialog mutes the page. */
export function Announcer() {
  return (
    <p role="status" className="sr-only">
      {useAnnouncement()}
    </p>
  );
}
