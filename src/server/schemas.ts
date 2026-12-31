import "server-only";
import { z } from "zod";
import { ordering } from "@/config/ordering";
import { normalizePhone } from "@/lib/checkout-validation";
import { orderStatuses } from "@/lib/types";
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

export const coordinates = z.strictObject({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
});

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
  location: coordinates.optional(),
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
    location: coordinates.optional(),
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
  location: coordinates.optional(),
  subtotal: paisa.optional(),
});

export const productFilter = z.object({
  category: slug.optional(),
  q: z.string().max(80).optional(),
  featured: z.enum(["true", "false"]).optional(),
});

const orderStatus = z.enum(orderStatuses);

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
  .strictObject({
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
export const posStatusEvent = z.strictObject({
  orderId: z.uuid(),
  eventId: z.string().trim().min(1).max(200),
  change: statusChange,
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

const option = z.strictObject({
  /** Only for an option that already exists */
  id: slug.optional(),
  name: text(30).pipe(z.string().min(1, "Give every option a name.")),
  detail: text(30).nullable().optional(),
  price: wholeRupees,
});
const noRepeats = (values: string[]) => new Set(values).size === values.length;
/** One price, or a full list of sizes or portions in display order. */
const pricing = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("single"), price: wholeRupees }),
  z.strictObject({
    kind: z.enum(["size", "portion"]),
    options: z
      .array(option)
      .min(2, "Add at least two options, or use one price.")
      .max(12)
      .refine((o) => noRepeats(o.map((v) => v.name.toLowerCase())), "Two options have the same name.")
      .refine((o) => noRepeats(o.flatMap((v) => v.id ?? [])), "An option is listed twice."),
  }),
]);
export type Pricing = z.infer<typeof pricing>;

const productFields = {
  name,
  category: slug,
  description: text(300).nullable(),
  serving: text(40).nullable(),
  featured: z.boolean(),
  pricing,
};
export const newProduct = z.strictObject({
  ...productFields,
  description: productFields.description.optional(),
  serving: productFields.serving.optional(),
  featured: productFields.featured.optional(),
});
export type NewProduct = z.infer<typeof newProduct>;
/** `active` shows or hides. `archived: false` brings it back hidden. */
const listing = { active: z.boolean(), archived: z.boolean() };
const oneListing = (c: { active?: boolean; archived?: boolean }) => !(c.active && c.archived);
export const productChange = z
  .strictObject({ ...productFields, ...listing })
  .partial()
  .refine(oneListing, "Something archived can't be shown.");
export type ProductChange = z.infer<typeof productChange>;
export const productOrder = z.strictObject({ category: slug, ids: z.array(slug).min(1).max(500) });

const categoryFields = { name, itemLabel: text(40).pipe(z.string().min(2, "is too short")) };
export const newCategory = z.strictObject(categoryFields);
export type NewCategory = z.infer<typeof newCategory>;
export const categoryChange = z
  .strictObject({ ...categoryFields, ...listing })
  .partial()
  .refine(oneListing, "Something archived can't be shown.");
export type CategoryChange = z.infer<typeof categoryChange>;
export const categoryOrder = z.strictObject({ slugs: z.array(slug).min(1).max(100) });

// ---------- Deals and promo codes ----------

const moment = z.iso.datetime({ offset: true }).transform((v) => new Date(v)).nullable();
const inOrder = (d: { startsAt: Date | null; endsAt: Date | null }) =>
  !d.startsAt || !d.endsAt || d.startsAt < d.endsAt;
const wrongDates = { path: ["endsAt"], message: "The end must be after the start." };

/** 90% at most: a typo like 100 would give food away. */
const percent = z.number().int().min(1, "Use 1% or more.").max(90, "Use 90% or less.");
const discountFields = {
  kind: z.enum(["percent", "fixed"]),
  /** Whole percent, or paisa */
  value: z.number().int(),
  /** null: the whole menu */
  productIds: z.array(slug).min(1, "Choose at least one product.").max(500).nullable(),
  minSubtotal: paisa.multipleOf(100, "must be whole rupees"),
  maxDiscount: wholeRupees.nullable(),
};
type DiscountFields = { kind: "percent" | "fixed"; value: number; minSubtotal: number; maxDiscount: number | null };
function checkDiscount(d: DiscountFields, ctx: z.RefinementCtx, offOrder: boolean) {
  const result = (d.kind === "percent" ? percent : wholeRupees).safeParse(d.value);
  for (const issue of result.error?.issues ?? []) ctx.addIssue({ code: "custom", path: ["value"], message: issue.message });
  if (d.maxDiscount !== null && (d.kind === "fixed" || !offOrder))
    ctx.addIssue({ code: "custom", path: ["maxDiscount"], message: "A most-off limit only works for a percentage off the whole order." });
  if (d.kind === "fixed" && offOrder && d.minSubtotal <= d.value)
    ctx.addIssue({ code: "custom", path: ["minSubtotal"], message: "The minimum order must be more than the discount, or the order could be free." });
}

const dealText = { title: name, description: text(300).nullable(), startsAt: moment, endsAt: moment };
const comboDetails = z
  .strictObject({
    kind: z.literal("combo"),
    ...dealText,
    price: wholeRupees,
    items: z
      .array(z.strictObject({ productId: slug, variantId: slug.nullable(), quantity: z.number().int().min(1).max(20) }))
      .min(1, "Choose what goes in the combo.")
      .max(12)
      .refine((l) => noRepeats(l.map((i) => `${i.productId}/${i.variantId}`)), "An item is listed twice.")
      .refine((l) => l.reduce((n, i) => n + i.quantity, 0) >= 2, "A combo needs at least two items."),
  })
  .refine(inOrder, wrongDates);
const discountDetails = z
  .strictObject({ ...discountFields, ...dealText })
  .refine(inOrder, wrongDates)
  .superRefine((d, ctx) => checkDiscount(d, ctx, d.productIds === null));
export type ComboDetails = z.infer<typeof comboDetails>;
export type DiscountDetails = z.infer<typeof discountDetails>;
export type DealDetails = ComboDetails | DiscountDetails;

/** Picks the right shape first, so a mistake is explained in that shape's own words. */
const anyDeal = z.looseObject({ kind: z.enum(["combo", "percent", "fixed"]) }).transform((v, ctx): DealDetails => {
  const result = (v.kind === "combo" ? comboDetails : discountDetails).safeParse(v);
  if (result.success) return result.data;
  for (const i of result.error.issues) ctx.addIssue({ code: "custom", path: i.path, message: i.message });
  return z.NEVER;
});
export const newDeal = anyDeal;
export const dealChange = z
  .strictObject({ details: anyDeal.optional(), active: listing.active.optional(), archived: listing.archived.optional() })
  .refine(oneListing, "Something archived can't be switched on.");
export type DealChange = z.infer<typeof dealChange>;

const codeDetails = z
  .strictObject({
    ...discountFields,
    usageLimit: z.number().int().min(1).max(1_000_000).nullable(),
    perCustomerLimit: z.number().int().min(1).max(1000).nullable(),
    startsAt: moment,
    endsAt: moment,
  })
  .refine(inOrder, wrongDates)
  .superRefine((d, ctx) => checkDiscount(d, ctx, true));
export type CodeDetails = z.infer<typeof codeDetails>;
export const newPromoCode = z.strictObject({
  code: promoCode.pipe(z.string().min(3, "Use at least 3 characters.")),
  details: codeDetails,
});
export const promoCodeChange = z
  .strictObject({ details: codeDetails.optional(), active: listing.active.optional(), archived: listing.archived.optional() })
  .refine(oneListing, "Something archived can't be switched on.");
export type PromoCodeChange = z.infer<typeof promoCodeChange>;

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
