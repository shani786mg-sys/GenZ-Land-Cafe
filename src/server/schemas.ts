import "server-only";
import { z } from "zod";
import { ordering } from "@/config/ordering";
import { normalizePhone } from "@/lib/checkout-validation";

const slug = z.string().min(1).max(80).regex(/^[a-z0-9-]+$/, "is not valid");
/** Trimmed, single-spaced, without control characters */
const text = (max: number) =>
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

export const adminOrdersFilter = z.object({
  status: orderStatus.optional(),
  cursor: z.uuid().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(30),
});
export const statusChange = z.object({
  status: orderStatus,
  /** The status the staff member was looking at, so two people can't collide */
  expectedStatus: orderStatus,
  note: text(300).optional(),
});
export const paymentChange = z.object({
  status: z.enum(["PAID", "FAILED", "REFUNDED"]),
  note: text(300).optional(),
});
export const availabilityChange = z.object({
  available: z.boolean(),
  variantId: slug.optional(),
});
export const orderingChange = z.object({
  enabled: z.boolean(),
  pauseMessage: text(160).nullable().optional(),
});
