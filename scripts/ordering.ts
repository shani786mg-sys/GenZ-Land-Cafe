/**
 * npm run ordering                      shows whether ordering is live, and what is missing
 * npm run ordering -- on
 * npm run ordering -- off "Back on Saturday"
 * npm run ordering -- setup-dev         local, unconfigured database only
 */
import "dotenv/config";
import { db } from "@/server/db";
import { loadOrdering, localCheckoutAllowed } from "@/server/ordering";
import { switchOrdering } from "@/server/ordering-switch";
import { configChange, saveConfig } from "@/server/restaurant-config";

const [command = "status", message] = process.argv.slice(2);

async function setupDevelopment() {
  if (!localCheckoutAllowed()) throw new Error("Test setup requires local development and a loopback database.");
  const { branch, enabled, info } = await loadOrdering();
  if (!branch || branch.slug !== "kahna-nau" || enabled || info.developmentOnly || branch.hours.length ||
      branch.zones.length || branch.deliveryEnabled || branch.pickupEnabled || branch.preparationMinutes != null ||
      branch.deliveryRadiusKm != null || await db().order.count())
    throw new Error("Refusing to replace existing restaurant settings. Use the admin panel.");

  // Test fixture only. This is an approximate Kahna Nau pin, not the confirmed shop location.
  const config = configChange.parse({
    service: { deliveryEnabled: true, pickupEnabled: true, preparationMinutes: 45 },
    coverage: { latitude: 31.37, longitude: 74.37, radiusKm: 5 },
    hours: Array.from({ length: 7 }, (_, day) => ({ day, opensAt: 0, closesAt: 0 })),
    zones: [{
      id: "kahna-local", name: "Kahna Nau", minimumOrder: 50_000,
      deliveryMinutes: 0, charges: [{ from: 0, fee: 0 }],
    }],
  });
  await db().$transaction(async (tx) => {
    await tx.restaurantSettings.update({ where: { id: 1 }, data: { developmentOnly: true } });
    await tx.paymentMethodSetting.updateMany({
      where: { method: { in: ["CASH_ON_DELIVERY", "CASH_AT_PICKUP"] } },
      data: { enabled: true },
    });
  });
  await saveConfig(config, null, branch.slug);
  await switchOrdering({ enabled: true, deliveryPaused: false, pickupPaused: false, pauseMessage: null }, null);
}

(async () => {
  if (command === "setup-dev") await setupDevelopment();
  else if (command === "on") await switchOrdering({ enabled: true, pauseMessage: null }, null);
  else if (command === "off") await switchOrdering({ enabled: false, pauseMessage: message ?? null }, null);
  else if (command !== "status") throw new Error("Use: status, on, off, or setup-dev");
  const { info, missing } = await loadOrdering();
  console.log(`Online ordering is ${info.live ? "enabled" : "off"}${info.developmentOnly ? " (development only)" : ""}.`);
  if (missing.length > 0) console.log(`Still to set up:\n${missing.map((m) => `  - ${m}`).join("\n")}`);
  if (info.coverage) console.log(`Delivery radius: ${info.coverage.radiusKm} km from ${info.coverage.latitude}, ${info.coverage.longitude}`);
  if (command !== "status") console.log("Pages pick this up within a minute. Checkout follows it at once.");
})()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => db().$disconnect());
