import type { Metadata } from "next";
import { LocationDetails } from "@/components/contact/location-details";
import { JsonLd } from "@/components/ui/json-ld";
import { PageIntro } from "@/components/ui/page-intro";
import { site } from "@/config/site";
import { pageMetadata } from "@/lib/metadata";
import { restaurantSchema } from "@/lib/structured-data";
import { getCatalog } from "@/server/menu";

export const metadata: Metadata = pageMetadata({
  title: "Contact and location",
  description: `Call ${site.name} on ${site.phone.display} or visit us at ${site.address.street}, ${site.address.locality}, ${site.address.city}.`,
  path: "/contact",
});

export default async function ContactPage() {
  const { ordering } = await getCatalog();
  return (
    <>
      <JsonLd data={restaurantSchema(ordering)} />
      <PageIntro title="Call or come by" />
      <div className="wrap pb-20">
        <LocationDetails />
      </div>
    </>
  );
}
