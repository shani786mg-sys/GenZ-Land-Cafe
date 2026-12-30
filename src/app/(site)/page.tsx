import type { Metadata } from "next";
import Link from "next/link";
import { LocationDetails } from "@/components/contact/location-details";
import { BrowseMenu } from "@/components/home/browse-menu";
import { DealsSection } from "@/components/home/deals-section";
import { HeroCarousel } from "@/components/home/hero-carousel";
import { HomeMenu } from "@/components/home/home-menu";
import { SizePicker } from "@/components/home/size-picker";
import { OrderPreferencesForm } from "@/components/ordering/order-preferences-form";
import { button } from "@/components/ui/button";
import { JsonLd } from "@/components/ui/json-ld";
import { site } from "@/config/site";
import { pageMetadata } from "@/lib/metadata";
import { restaurantSchema } from "@/lib/structured-data";
import { getCatalog } from "@/server/menu";

export const metadata: Metadata = {
  ...pageMetadata({
    title: "Order food online in Kahna Nau, Lahore",
    description: site.description,
    path: "/",
  }),
  title: { absolute: `${site.name} | Order food online in Kahna Nau, Lahore` },
};

export default async function HomePage() {
  const { ordering } = await getCatalog();
  return (
    <>
      <JsonLd data={restaurantSchema(ordering)} />
      <h1 className="sr-only">{site.name}: order food online in Kahna Nau, Lahore</h1>
      <HeroCarousel />

      <section aria-label="Delivery or pickup" className="border-y border-border bg-surface">
        <div className="wrap py-3">
          <OrderPreferencesForm
            layout="inline"
            action={
              <Link href="/menu" className={button("primary", "md", "min-h-13 max-lg:hidden")}>
                Start your order
              </Link>
            }
          />
        </div>
      </section>

      <HomeMenu />
      <BrowseMenu />
      <DealsSection />
      <SizePicker />

      <section aria-labelledby="location-title" className="border-t border-border">
        <div className="wrap reveal py-12 lg:py-16">
          <h2 id="location-title" className="display-heading mb-6">
            Find us in Kahna Nau
          </h2>
          <LocationDetails />
        </div>
      </section>
    </>
  );
}
