import "server-only";
import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import type { RestaurantConfig, Settings } from "@/lib/admin/types";
import { dayNames, type Shift } from "@/lib/hours";
import { db, type Tx } from "@/server/db";
import { ApiError } from "@/server/http";
import { loadOrdering } from "@/server/ordering";
import { toControl } from "@/server/ordering-switch";
import { coordinates } from "@/server/schemas";

// ---------- Rules ----------

const DAY = 24 * 60;
const WEEK = 7 * DAY;
const minuteOfDay = z.number().int().min(0).max(DAY - 1);
const minutes = z.number().int().positive().max(600).nullable();
const rupees = z.number().int().min(0).max(100_000_000).multipleOf(100, "must be whole rupees");
/** Keeps line breaks, drops other control characters */
const policy = z
  .string()
  .max(3000)
  .transform((v) => v.replace(/[^\P{Cc}\n]/gu, "").replace(/\n{3,}/g, "\n\n").trim() || null)
  .nullable();

const service = z.strictObject({
  deliveryEnabled: z.boolean(),
  pickupEnabled: z.boolean(),
  preparationMinutes: minutes,
});
const coverage = coordinates.extend({ radiusKm: z.number().positive().max(500) }).nullable();

/** Two shifts clash when one opens before the other has closed, on any day. */
function clash(shifts: Shift[]): Shift | undefined {
  const spans = shifts
    .map((shift) => {
      const start = shift.day * DAY + shift.opensAt;
      const length = shift.closesAt - shift.opensAt;
      return { shift, start, end: start + (length > 0 ? length : length + DAY) };
    })
    .sort((a, b) => a.start - b.start);
  return spans.find((s, i) => {
    const next = spans[(i + 1) % spans.length];
    if (!next || next === s) return false;
    return s.end > next.start + (i === spans.length - 1 ? WEEK : 0);
  })?.shift;
}

const hours = z
  .array(z.strictObject({ day: z.number().int().min(0).max(6), opensAt: minuteOfDay, closesAt: minuteOfDay }))
  .max(28)
  .superRefine((shifts, ctx) => {
    const bad = clash(shifts);
    if (bad)
      ctx.addIssue({ code: "custom", message: `${dayNames[bad.day]}'s hours run into the next opening.` });
  });

const zones = z
  .array(
    z.strictObject({
      id: z.string().max(80).regex(/^[a-z0-9-]+$/, "use lower-case letters, numbers and dashes").optional(),
      name: z.string().trim().min(2, "Name the area.").max(80),
      minimumOrder: rupees,
      deliveryMinutes: z.number().int().min(0).max(600).nullable(),
      charges: z
        .array(z.strictObject({ from: rupees, fee: rupees }))
        .min(1, "Add a delivery charge.")
        .max(10)
        .refine((c) => c.some((x) => x.from === 0), "Every area needs a charge that starts from Rs 0.")
        .refine((c) => new Set(c.map((x) => x.from)).size === c.length, "An area has two charges for the same order amount."),
    }),
  )
  .max(100)
  .transform((list) => list.map((z) => ({ ...z, id: z.id ?? toSlug(z.name) })))
  .superRefine((list, ctx) => {
    const seen = new Set<string>();
    for (const z of list) {
      const name = z.name.toLowerCase();
      if (!z.id) ctx.addIssue({ code: "custom", message: `Use English letters or numbers in "${z.name}".` });
      if (seen.has(z.id) || seen.has(`name:${name}`))
        ctx.addIssue({ code: "custom", message: `${z.name} is listed twice.` });
      seen.add(z.id).add(`name:${name}`);
    }
  });

const toSlug = (name: string) =>
  name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 80);

const policies = z.strictObject({
  cancellationPolicy: policy,
  refundPolicy: policy,
  retentionDays: z.number().int().min(7, "Use 7 days or more.").max(3650).nullable(),
});

/** Each part is saved as a whole. Parts left out stay as they are. */
export const configChange = z
  .strictObject({ service, coverage, hours, zones, policies })
  .partial()
  .refine((c) => Object.values(c).some((v) => v !== undefined), "Nothing to change.");
export type ConfigChange = z.infer<typeof configChange>;

// ---------- Saving ----------

export async function saveConfig(
  change: ConfigChange,
  adminUserId: string | null,
  branchSlug?: string,
): Promise<void> {
  await db().$transaction(async (tx) => {
    const branch = await tx.branch.findFirst({
      where: { active: true, ...(branchSlug && { slug: branchSlug }) },
      orderBy: { createdAt: "asc" },
    });
    if (!branch) throw new ApiError(404, "NOT_FOUND", "That branch was not found.");
    const branchId = branch.id;
    // Two saves at once would otherwise mix their hours or charges.
    await tx.$queryRaw`SELECT 1 FROM branches WHERE id = ${branchId}::uuid FOR UPDATE`;

    if (change.service) await tx.branch.update({ where: { id: branchId }, data: change.service });
    if (change.coverage !== undefined) {
      await tx.branch.update({
        where: { id: branchId },
        data: {
          latitude: change.coverage?.latitude ?? null,
          longitude: change.coverage?.longitude ?? null,
          deliveryRadiusKm: change.coverage?.radiusKm ?? null,
        },
      });
    }
    if (change.hours) {
      await tx.branchHours.deleteMany({ where: { branchId } });
      await tx.branchHours.createMany({
        data: change.hours.map(({ day, ...h }) => ({ branchId, dayOfWeek: day, ...h })),
      });
    }
    if (change.zones) await saveZones(tx, branchId, change.zones);
    if (change.policies) {
      await tx.restaurantSettings.upsert({
        where: { id: 1 },
        create: { id: 1, ...change.policies },
        update: change.policies,
      });
    }
    await tx.activityLog.create({
      data: {
        adminUserId,
        action: "restaurant.configured",
        entityType: "branch",
        entityId: branchId,
        metadata: { parts: Object.keys(change) } satisfies Prisma.InputJsonObject,
      },
    });
  });
}

/** Zones left out are switched off, never deleted, because past orders refer to them. */
async function saveZones(tx: Tx, branchId: string, list: NonNullable<ConfigChange["zones"]>) {
  await tx.deliveryZone.updateMany({
    where: { branchId, slug: { notIn: list.map((z) => z.id) } },
    data: { active: false },
  });
  for (const [displayOrder, z] of list.entries()) {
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
      data: z.charges.map((c) => ({ zoneId: zone.id, minSubtotalMinor: c.from, feeMinor: c.fee })),
    });
  }
}

// ---------- Reading ----------

export async function getSettings(): Promise<Settings> {
  const state = await loadOrdering();
  const { branch } = state;
  const settings = await db().restaurantSettings.findUnique({ where: { id: 1 } });
  const withoutPhoto = await db().product.count({ where: { active: true, categoryId: { not: null }, images: { none: {} } } });
  const config: RestaurantConfig = {
    coverage: state.info.coverage,
    service: {
      deliveryEnabled: !!branch?.deliveryEnabled,
      pickupEnabled: !!branch?.pickupEnabled,
      preparationMinutes: branch?.preparationMinutes ?? null,
    },
    hours: state.info.hours,
    // Unfinished zones too, so they can be completed.
    zones: (branch?.zones ?? []).map((z) => ({
      id: z.slug,
      name: z.name,
      minimumOrder: z.minimumOrderMinor,
      deliveryMinutes: z.deliveryMinutes,
      charges: z.charges.map((c) => ({ from: c.minSubtotalMinor, fee: c.feeMinor })),
    })),
    policies: {
      cancellationPolicy: settings?.cancellationPolicy ?? null,
      refundPolicy: settings?.refundPolicy ?? null,
      retentionDays: settings?.retentionDays ?? null,
    },
  };

  const where: Record<string, string> = {
    "Opening hours": "/admin/settings#hours",
    "Delivery or pickup switched on": "/admin/delivery",
    "At least one delivery area with its charge": "/admin/delivery#areas",
    "A staff account that can accept orders": "/admin/staff",
  };
  const optional = (label: string, done: boolean, href: string) => ({ label, done, required: false, href });
  return {
    config,
    ordering: toControl(state),
    checklist: [
      ...state.requirements.map((r) => ({ ...r, required: true, href: where[r.label] ?? null })),
      optional("Preparation time", config.service.preparationMinutes !== null, "/admin/settings#preparation"),
      ...(config.service.deliveryEnabled
        ? [
            optional(
              "Delivery time for every area",
              config.zones.length > 0 && config.zones.every((z) => z.deliveryMinutes !== null),
              "/admin/delivery#areas",
            ),
          ]
        : []),
      optional("Cancellation policy", config.policies.cancellationPolicy !== null, "/admin/settings#policies"),
      optional("Refund policy", config.policies.refundPolicy !== null, "/admin/settings#policies"),
      optional("How long customer details are kept", config.policies.retentionDays !== null, "/admin/settings#privacy"),
      optional(
        withoutPhoto === 0 ? "Product photos" : `Product photos (${withoutPhoto} missing)`,
        withoutPhoto === 0,
        "/admin/menu?show=no-photo",
      ),
    ],
  };
}

/** What the public terms and privacy pages may show */
export async function getPolicies(): Promise<RestaurantConfig["policies"]> {
  const s = await db().restaurantSettings.findUnique({ where: { id: 1 } });
  return {
    cancellationPolicy: s?.cancellationPolicy ?? null,
    refundPolicy: s?.refundPolicy ?? null,
    retentionDays: s?.retentionDays ?? null,
  };
}
