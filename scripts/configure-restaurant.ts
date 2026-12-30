/**
 * Loads opening hours, delivery zones, charges and times from a JSON file. Copy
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

const time = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'use 24-hour "HH:MM"')
  .transform((t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3)));
/** Whole rupees in the file, paisa in the database */
const rupees = z.number().int().min(0).max(1_000_000).transform((r) => r * 100);
const minutes = z.number().int().positive().max(600).nullable();

const schema = z.strictObject({
  branch: z.string(),
  pickupEnabled: z.boolean(),
  deliveryEnabled: z.boolean(),
  preparationMinutes: minutes,
  hours: z.array(z.strictObject({ days: z.array(z.enum(dayNames)).min(1), opens: time, closes: time })),
  deliveryZones: z.array(
    z.strictObject({
      id: z.string().regex(/^[a-z0-9-]+$/, "use lower-case letters, numbers and dashes"),
      name: z.string().trim().min(2).max(80),
      minimumOrder: rupees,
      deliveryMinutes: minutes,
      charges: z
        .array(z.strictObject({ fromSubtotal: rupees, fee: rupees }))
        .min(1)
        .refine((c) => c.some((x) => x.fromSubtotal === 0), "needs a charge with fromSubtotal 0"),
    }),
  ),
});

export async function configureRestaurant(raw: unknown) {
  const config = schema.parse(raw);
  await db().$transaction(async (tx) => {
    const branch = await tx.branch.update({
      where: { slug: config.branch },
      data: {
        pickupEnabled: config.pickupEnabled,
        deliveryEnabled: config.deliveryEnabled,
        preparationMinutes: config.preparationMinutes,
      },
    });
    const branchId = branch.id;
    await tx.branchHours.deleteMany({ where: { branchId } });
    await tx.branchHours.createMany({
      data: config.hours.flatMap((h) =>
        h.days.map((day) => ({
          branchId,
          dayOfWeek: dayNames.indexOf(day),
          opensAt: h.opens,
          closesAt: h.closes,
        })),
      ),
    });
    await tx.deliveryZone.updateMany({
      where: { branchId, slug: { notIn: config.deliveryZones.map((z) => z.id) } },
      data: { active: false },
    });
    for (const [displayOrder, z] of config.deliveryZones.entries()) {
      const data = {
        name: z.name,
        active: true,
        minimumOrderMinor: z.minimumOrder,
        deliveryMinutes: z.deliveryMinutes,
        displayOrder,
      };
      const zone = await tx.deliveryZone.upsert({
        where: { branchId_slug: { branchId, slug: z.id } },
        create: { branchId, slug: z.id, ...data },
        update: data,
      });
      await tx.deliveryCharge.deleteMany({ where: { zoneId: zone.id } });
      await tx.deliveryCharge.createMany({
        data: z.charges.map((c) => ({
          zoneId: zone.id,
          minSubtotalMinor: c.fromSubtotal,
          feeMinor: c.fee,
        })),
      });
    }
    await tx.activityLog.create({
      data: { action: "restaurant.configured", entityType: "branch", entityId: branchId },
    });
  });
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
