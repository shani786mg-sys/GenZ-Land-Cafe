import Link from "next/link";
import { button } from "@/components/ui/button";

export function EmptyCart({ onLeave }: { onLeave?: () => void }) {
  return (
    <div className="rise flex flex-col items-start gap-3">
      {/* Takes focus when the last item is removed */}
      <p data-empty-cart tabIndex={-1} className="display-heading outline-none">
        Nothing in here yet.
      </p>
      <p className="text-muted">Add something from the menu and it will show up here.</p>
      <Link href="/menu" onClick={onLeave} className={button("primary", "md", "mt-3")}>
        Browse the menu
      </Link>
    </div>
  );
}
