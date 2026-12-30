import Link from "next/link";
import { Logo } from "@/components/ui/logo";
import { mainNav, site } from "@/config/site";
import { getCatalog } from "@/server/menu";

const link = "inline-flex min-h-9 items-center text-muted transition-colors hover:text-foreground";

export async function SiteFooter() {
  const { categories } = await getCatalog();
  return (
    <footer className="border-t border-border">
      <div className="wrap flex flex-col gap-6 py-8 lg:flex-row lg:items-center lg:gap-12">
        <Logo className="h-20 self-start lg:self-center" />
        <div className="flex-1 space-y-1">
          <nav aria-label="Footer">
            <ul className="flex flex-wrap gap-x-6">
              {[...mainNav, { label: "Track order", href: "/track-order" }].map((item) => (
                <li key={item.href}>
                  <Link href={item.href} className={`${link} font-semibold text-foreground!`}>
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          <nav aria-label="Footer menu categories">
            <ul className="flex flex-wrap gap-x-5 text-sm">
              {categories.map((category) => (
                <li key={category.slug}>
                  <Link href={`/menu/${category.slug}`} className={link}>
                    {category.name}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </div>
        <address className="text-sm text-muted not-italic lg:text-right">
          <a href={site.phone.href} className={`${link} price text-xl text-primary!`}>
            {site.phone.display}
          </a>
          <p>
            {site.address.locality}, {site.address.city} {site.address.postalCode}
          </p>
          {site.socials.length > 0 && (
            <ul className="mt-1 flex flex-wrap gap-4 lg:justify-end">
              {site.socials.map((social) => (
                <li key={social.href}>
                  <a href={social.href} className={link} rel="noopener noreferrer" target="_blank">
                    {social.label}
                  </a>
                </li>
              ))}
            </ul>
          )}
        </address>
      </div>

      <div className="border-t border-border">
        <div className="wrap flex flex-wrap items-center justify-between gap-x-8 py-2 text-sm text-muted">
          <p>Developed by Concept House Solutions</p>
          <ul className="flex gap-6">
            <li>
              <Link href="/privacy-policy" className={link}>
                Privacy Policy
              </Link>
            </li>
            <li>
              <Link href="/terms" className={link}>
                Terms and Conditions
              </Link>
            </li>
          </ul>
        </div>
      </div>
    </footer>
  );
}
