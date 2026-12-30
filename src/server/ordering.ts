import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { isOpen, nextOpening, type Shift } from "@/lib/hours";
import { formatPrice } from "@/lib/pricing";
import type { FulfilmentMode, OrderingInfo, PaymentMethodId, Quote } from "@/lib/types";
import { db, type Tx } from "@/server/db";

/**
 * Methods with working code behind them. A database setting alone can never
 * switch on card, JazzCash or Easypaisa: add the integration, then list it here.
 */
const IMPLEMENTED: Record<FulfilmentMode, PaymentMethodId[]> = {
  delivery: ["CASH_ON_DELIVERY"],
  pickup: ["CASH_AT_PICKUP"],
};

const branchInclude = {
  hours: { orderBy: [{ dayOfWeek: "asc" }, { opensAt: "asc" }] },
  zones: {
    where: { active: true },
    orderBy: [{ displayOrder: "asc" }, { name: "asc" }],
    include: { charges: { orderBy: { minSubtotalMinor: "asc" } } },
  },
} satisfies Prisma.BranchInclude;

/** Loads everything that decides whether, where and how an order can be placed. */
export async function loadOrdering(tx: Tx = db(), branchSlug?: string) {
  // One at a time: inside a transaction these share a single connection.
  const settings = await tx.restaurantSettings.findUnique({ where: { id: 1 } });
  const branch = await tx.branch.findFirst({
      where: { active: true, ...(branchSlug && { slug: branchSlug }) },
      orderBy: { createdAt: "asc" },
      include: branchInclude,
    });
  const methods = await tx.paymentMethodSetting.findMany({ where: { enabled: true } });
  const orderStaff = await tx.adminUser.count({
      where: {
        active: true,
        // An invited person who hasn't chosen a password can't sign in yet.
        accounts: { some: { password: { not: null } } },
        role: { permissions: { some: { permissionKey: "orders.accept" } } },
      },
    });

  const enabled = new Set<string>(methods.map((m) => m.method));
  const paymentMethods = {
    delivery: IMPLEMENTED.delivery.filter((m) => enabled.has(m)),
    pickup: IMPLEMENTED.pickup.filter((m) => enabled.has(m)),
  };
  const hours: Shift[] = (branch?.hours ?? []).map((h) => ({
    day: h.dayOfWeek,
    opensAt: h.opensAt,
    closesAt: h.closesAt,
  }));
  // A zone without a charge from Rs 0 is unfinished, so it is never offered.
  const zoneRows = (branch?.zones ?? []).filter((z) => z.charges[0]?.minSubtotalMinor === 0);
  const delivery =
    !!branch?.deliveryEnabled && !branch.deliveryPaused && zoneRows.length > 0 && paymentMethods.delivery.length > 0;
  const pickup =
    !!branch?.pickupEnabled && !branch.pickupPaused && paymentMethods.pickup.length > 0;

  /** Everything ordering depends on. It cannot be switched on until all are done. */
  const requirements: { label: string; done: boolean }[] = [
    { label: "An active branch", done: !!branch },
    { label: "Opening hours", done: hours.length > 0 },
    { label: "Delivery or pickup switched on", done: !!branch?.deliveryEnabled || !!branch?.pickupEnabled },
  ];
  if (branch?.deliveryEnabled)
    requirements.push(
      { label: "At least one delivery zone with its charge", done: zoneRows.length > 0 },
      { label: "Cash on Delivery enabled", done: paymentMethods.delivery.length > 0 },
    );
  if (branch?.pickupEnabled)
    requirements.push({ label: "Cash at Pickup enabled", done: paymentMethods.pickup.length > 0 });
  requirements.push({ label: "A staff account that can accept orders", done: orderStaff > 0 });
  const missing = requirements.filter((r) => !r.done).map((r) => r.label);

  const info: OrderingInfo = {
    live: !!settings?.orderingEnabled && missing.length === 0,
    pauseMessage: settings?.pauseMessage ?? null,
    branch: branch?.slug ?? null,
    timezone: branch?.timezone ?? "Asia/Karachi",
    hours,
    delivery,
    pickup,
    zones: zoneRows.map((z) => ({
      id: z.slug,
      name: z.name,
      minimumOrder: z.minimumOrderMinor,
      charges: z.charges.map((c) => ({ from: c.minSubtotalMinor, fee: c.feeMinor })),
    })),
    paymentMethods,
  };
  return { info, requirements, missing, branch, zoneRows, enabled: !!settings?.orderingEnabled };
}

export type OrderingState = Awaited<ReturnType<typeof loadOrdering>>;

/** Whether an order can be placed at this moment, before looking at the items. */
export function orderingBlocks(
  { info }: OrderingState,
  mode: FulfilmentMode,
  zoneId: string | null,
  subtotal: number,
  now: Date,
): Quote["blocks"] {
  if (!info.live) {
    return [
      { code: "ORDERING_OFF", message: info.pauseMessage ?? "Online ordering isn't open yet." },
    ];
  }
  const blocks: Quote["blocks"] = [];
  if (!isOpen(info.hours, now, info.timezone)) {
    const next = nextOpening(info.hours, now, info.timezone);
    blocks.push({
      code: "RESTAURANT_CLOSED",
      message: `The café is closed right now.${next ? ` It opens ${next}.` : ""}`,
    });
  }
  if (mode === "pickup") {
    if (!info.pickup)
      blocks.push({ code: "PICKUP_UNAVAILABLE", message: "Pickup isn't available right now." });
    return blocks;
  }
  if (!info.delivery) {
    blocks.push({ code: "DELIVERY_UNAVAILABLE", message: "Delivery isn't available right now." });
    return blocks;
  }
  if (!zoneId) {
    blocks.push({ code: "ZONE_REQUIRED", message: "Choose your delivery area." });
    return blocks;
  }
  const zone = info.zones.find((z) => z.id === zoneId);
  if (!zone) {
    blocks.push({ code: "ZONE_UNSUPPORTED", message: "We don't deliver to that area yet." });
  } else if (subtotal < zone.minimumOrder) {
    blocks.push({
      code: "BELOW_MINIMUM",
      message: `The minimum order for ${zone.name} is ${formatPrice(zone.minimumOrder)}.`,
    });
  }
  return blocks;
}
