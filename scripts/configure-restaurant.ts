/**
 * Loads opening hours, delivery zones, charges and times from a JSON file. The
 * same settings can be edited in the admin portal. Copy
 * config/restaurant.example.json, fill in what the café has confirmed, then:
 *
 *   npm run restaurant:configure -- config/restaurant.json
 *
 * The file is the full picture: hours are replaced, and zones it leaves out are
 * switched off (never deleted, because past orders refer to them). It never
 * turns ordering on; `npm run ordering -- on` does.
 */
import "dotenv/config";
import { readFileSync } from "node:fs";
import { z } from "zod";
import { dayNames } from "@/lib/hours";
import { db } from "@/server/db";
import { loadOrdering } from "@/server/ordering";
import { configChange, saveConfig } from "@/server/restaurant-config";
import { coordinates } from "@/server/schemas";

const time = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'use 24-hour "HH:MM"')
  .transform((t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3)));
/** Whole rupees in the file, paisa everywhere else */
const rupees = z.number().int().min(0).max(1_000_000).transform((r) => r * 100);
const minutes = z.number().int().positive().max(600).nullable();

const schema = z.strictObject({
  branch: z.string(),
  pickupEnabled: z.boolean(),
  deliveryEnabled: z.boolean(),
  preparationMinutes: minutes,
  coverage: coordinates.extend({ radiusKm: z.number().positive().max(500) }).nullable().optional(),
  hours: z.array(z.strictObject({ days: z.array(z.enum(dayNames)).min(1), opens: time, closes: time })),
  deliveryZones: z.array(
    z.strictObject({
      id: z.string(),
      name: z.string(),
      minimumOrder: rupees,
      deliveryMinutes: z.number().int().min(0).max(600).nullable(),
      charges: z.array(z.strictObject({ fromSubtotal: rupees, fee: rupees })),
    }),
  ),
});

export async function configureRestaurant(raw: unknown) {
  const { branch, hours, coverage, deliveryZones, ...service } = schema.parse(raw);
  const change = configChange.parse({
    service,
    ...(coverage !== undefined && { coverage }),
    hours: hours.flatMap((h) =>
      h.days.map((day) => ({ day: dayNames.indexOf(day), opensAt: h.opens, closesAt: h.closes })),
    ),
    zones: deliveryZones.map((z) => ({
      ...z,
      charges: z.charges.map((c) => ({ from: c.fromSubtotal, fee: c.fee })),
    })),
  });
  await saveConfig(change, null, branch);
  return loadOrdering();
}

if (process.argv[1]?.endsWith("configure-restaurant.ts")) {
  const file = process.argv[2];
  (async () => {
    if (!file) throw new Error("Usage: npm run restaurant:configure -- <file.json>");
    const { missing } = await configureRestaurant(JSON.parse(readFileSync(file, "utf8")));
    console.log(
      missing.length > 0
        ? `Saved. Still needed before ordering can open:\n${missing.map((m) => `  - ${m}`).join("\n")}`
        : "Saved. Everything is set up. Run `npm run ordering -- on` when the staff are ready.",
    );
  })()
    .catch((error: unknown) => {
      console.error(error instanceof z.ZodError ? z.prettifyError(error) : error instanceof Error ? error.message : error);
      process.exitCode = 1;
    })
    .finally(() => db().$disconnect());
}
