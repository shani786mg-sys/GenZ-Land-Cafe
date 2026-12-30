import { Navigation, Phone } from "lucide-react";
import { button } from "@/components/ui/button";
import { site } from "@/config/site";
import { dayNames, formatMinutes } from "@/lib/hours";
import { getCatalog } from "@/server/menu";

/** Monday first. A day can have two shifts. */
const week = [1, 2, 3, 4, 5, 6, 0] as const;

export async function LocationDetails() {
  const { ordering } = await getCatalog();
  return (
    <div className="grid gap-10 lg:grid-cols-[1.3fr_1fr] lg:gap-20">
      <div>
        <a
          href={site.phone.href}
          className="display-title inline-block text-primary transition-colors hover:text-hover"
        >
          {site.phone.display}
        </a>
        <address className="mt-5 text-lg not-italic lg:text-xl">
          {site.address.street}
          <br />
          {site.address.locality}, {site.address.city} {site.address.postalCode}
        </address>
        <div className="mt-7 flex flex-wrap gap-3">
          <a
            href={site.directionsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className={button("primary", "lg")}
          >
            <Navigation size={20} aria-hidden />
            Get Directions
          </a>
          <a href={site.phone.href} className={button("outline", "lg")}>
            <Phone size={20} aria-hidden />
            Call Restaurant
          </a>
        </div>
      </div>

      <dl className="self-end border-t border-border">
        <div className="border-b border-border py-5">
          <dt className="font-bold">Opening hours</dt>
          <dd className="mt-1 text-muted">
            {ordering.hours.length > 0 ? (
              <ul>
                {week.map((day) => (
                  <li key={day}>
                    {dayNames[day]}:{" "}
                    {ordering.hours
                      .filter((h) => h.day === day)
                      .map((h) => `${formatMinutes(h.opensAt)} to ${formatMinutes(h.closesAt)}`)
                      .join(", ") || "closed"}
                  </li>
                ))}
              </ul>
            ) : (
              "Call before you visit to check today's hours."
            )}
          </dd>
        </div>
        <div className="border-b border-border py-5">
          <dt className="font-bold">Delivery</dt>
          <dd className="mt-1 text-muted">
            {ordering.delivery
              ? ordering.zones.map((z) => z.name).join(", ")
              : "Call to check that we deliver to your area, and the charge."}
          </dd>
        </div>
      </dl>
    </div>
  );
}
