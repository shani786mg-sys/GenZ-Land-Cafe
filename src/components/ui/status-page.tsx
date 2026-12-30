import { Phone } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { button } from "@/components/ui/button";
import { site } from "@/config/site";

/** For pages whose feature isn't connected yet: says so and offers a way forward. */
export function StatusPage({
  title,
  children,
  showCall = false,
}: {
  title: string;
  children: ReactNode;
  showCall?: boolean;
}) {
  return (
    <div className="wrap flex min-h-[60svh] flex-col justify-center py-16">
      <h1 className="display-title max-w-[16ch] text-balance">{title}</h1>
      <div className="mt-5 max-w-[56ch] space-y-3 text-lg text-muted">{children}</div>
      <div className="mt-8 flex flex-wrap gap-3">
        <Link href="/menu" className={button("primary", "lg")}>
          Browse the menu
        </Link>
        {showCall && (
          <a href={site.phone.href} className={button("outline", "lg")}>
            <Phone size={20} aria-hidden />
            {site.phone.display}
          </a>
        )}
      </div>
    </div>
  );
}
