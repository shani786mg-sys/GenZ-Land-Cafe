import type { ReactNode } from "react";

/** Remounts on navigation, which replays the short page fade. */
export default function Template({ children }: { children: ReactNode }) {
  return <div className="page-in">{children}</div>;
}
