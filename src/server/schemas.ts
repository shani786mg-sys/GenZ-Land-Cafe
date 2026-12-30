import "server-only";
import { z } from "zod";
import { ordering } from "@/config/ordering";
import { normalizePhone } from "@/lib/checkout-validation";
import { roles, type RoleKey } from "@/server/permissions";

const slug = z.string().min(1).max(80).regex(/^[a-z0-9-]+$/, "is not valid");
/** Trimmed, single-spaced, without control characters */
export const text = (max: number) =>
  z
    .string()
    .max(max)
    .transform((v) => v.replace(/[\p{Cc}\p{Cf}]+/gu, " ").replace(/\s+/g, " ").trim());
const paisa = z.number().int().min(0).max(1_000_000_000);

export const phone = z.string().max(24).transform((value, ctx) => {
  const normalized = normalizePhone(value);
  if (!normalized) {
    ctx.addIssue({ code: "custom", message: "Enter a Pakistani mobile number, like 0300 1234567." });
    return z.NEVER;
  }
  return normalized;
});

const mode = z.enum(["delivery", "pickup"]);

const item = z.object({
  productId: slug,
  variantId: slug.nullable().default(null),
  addOnIds: z.array(slug).max(20).default([]).transform((ids) => [...new Set(ids)].sort()),
  quantity: z.number().int().min(1).max(ordering.maxQuantityPerItem),
  instructions: text(ordering.maxInstructionsLength).default(""),
  /** The price the customer was looking at. Only ever compared, never charged. */
  expectedUnitPrice: paisa.optional(),
});

const items = z.array(item).min(1, "Your cart is empty.").max(ordering.maxLinesPerOrder);
const promoCode = z.string().trim().toUpperCase().max(40).regex(/^[A-Z0-9-]+$/, "is not valid");

export const quoteSchema = z.object({
  branch: slug.optional(),
  mode,
  zoneId: slug.nullable().default(null),
  items,
  promoCode: promoCode.optional(),
});
export type QuoteInput = z.infer<typeof quoteSchema>;

export const orderSchema = z
  .object({
    branch: slug.optional(),
    customer: z.object({
      name: text(80).pipe(z.string().min(2, "Enter your full name.")),
      phone,
    }),
    mode,
    zoneId: slug.nullable().default(null),
    address: text(160).default(""),
    addressDetails: text(120).default(""),
    instructions: text(ordering.maxInstructionsLength).default(""),
    paymentMethod: z.enum(["CASH_ON_DELIVERY", "CASH_AT_PICKUP", "CARD", "JAZZCASH", "EASYPAISA"]),
    items,
    promoCode: promoCode.optional(),
    /** The total the customer agreed to. The order is refused if ours differs. */
    expectedTotal: paisa,
  })
  .refine((o) => o.mode === "pickup" || o.address.length >= 5, {
    path: ["address"],
    message: "Enter your house and street.",
  });
export type OrderInput = z.infer<typeof orderSchema>;

export const trackSchema = z.object({
  reference: z.string().trim().toUpperCase().regex(/^GZ-[0-9A-Z]{8}$/, "Enter it like GZ-7KQ4M2XH."),
  phone,
});

export const deliverySchema = z.object({
  branch: slug.optional(),
  zoneId: slug,
  subtotal: paisa.optional(),
});

export const productFilter = z.object({
  category: slug.optional(),
  q: z.string().max(80).optional(),
  featured: z.enum(["true", "false"]).optional(),
});

const orderStatus = z.enum([
  "RECEIVED", "ACCEPTED", "PREPARING", "READY_FOR_PICKUP",
  "OUT_FOR_DELIVERY", "COMPLETED", "REJECTED", "CANCELLED",
]);

/** A calendar day in Lahore */
const day = z.iso.date();

export const adminOrdersFilter = z.object({
  status: orderStatus.optional(),
  mode: mode.optional(),
  from: day.optional(),
  to: day.optional(),
  cursor: z.uuid().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(30),
});
/** Sent as a body, so names and numbers never reach an address bar or access log */
export const adminOrdersSearch = adminOrdersFilter.extend({ q: text(80).optional() });
export const statusChange = z
  .object({
    status: orderStatus,
    /** The status the staff member was looking at, so two people can't collide */
    expectedStatus: orderStatus,
    /** The reason. Staff only, and permanent. */
    note: text(300).optional(),
  })
  .refine((c) => (c.status !== "REJECTED" && c.status !== "CANCELLED") || (c.note?.length ?? 0) >= 3, {
    path: ["note"],
    message: "Give a reason.",
  });
export const paymentChange = z.object({
  status: z.enum(["PAID", "FAILED", "REFUNDED"]),
  note: text(300).optional(),
});
export const availabilityChange = z.object({
  available: z.boolean(),
  variantId: slug.optional(),
});
export const orderingChange = z
  .object({
    enabled: z.boolean().optional(),
    deliveryPaused: z.boolean().optional(),
    pickupPaused: z.boolean().optional(),
    pauseMessage: text(160).nullable().optional(),
  })
  .refine((c) => Object.values(c).some((v) => v !== undefined), "Nothing to change.");

// ---------- Reports ----------

export const reportRange = z
  .object({ from: day, to: day })
  .refine((r) => r.from <= r.to, { path: ["to"], message: "Must not be before the start date." })
  .refine((r) => Date.parse(r.to) - Date.parse(r.from) <= 366 * 86_400_000, {
    path: ["to"],
    message: "Choose a year or less.",
  });

// ---------- Menu ----------

const wholeRupees = paisa.min(100, "must be Rs 1 or more").multipleOf(100, "must be whole rupees");
const name = text(80).pipe(z.string().min(2, "is too short"));

export const productChange = z.strictObject({
  name: name.optional(),
  description: text(300).nullable().optional(),
  featured: z.boolean().optional(),
  price: wholeRupees.optional(),
  variants: z.array(z.strictObject({ id: slug, price: wholeRupees })).max(20).optional(),
});
export type ProductChange = z.infer<typeof productChange>;

export const categoryChange = z.strictObject({
  name: name.optional(),
  itemLabel: text(40).pipe(z.string().min(2, "is too short")).optional(),
  active: z.boolean().optional(),
});
export const categoryOrder = z.strictObject({ slugs: z.array(slug).min(1).max(100) });

// ---------- Staff accounts ----------

const role = z.enum(Object.keys(roles) as [RoleKey, ...RoleKey[]]);
export const newStaff = z.strictObject({
  name,
  email: z.string().trim().toLowerCase().pipe(z.email("Enter a valid email address.").max(120)),
  role,
});
export const staffChange = z.strictObject({ role: role.optional(), active: z.boolean().optional() });
export const passwordSetup = z.strictObject({
  token: z.string().min(20).max(100),
  password: z.string().min(12, "Use at least 12 characters.").max(128),
});
