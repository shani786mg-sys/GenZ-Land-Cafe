import type { FulfilmentMode } from "@/lib/types";

export interface CheckoutFields {
  name: string;
  phone: string;
  area: string;
  address: string;
  addressDetails: string;
  instructions: string;
}

export type CheckoutErrors = Partial<Record<keyof CheckoutFields, string>>;

/** Pakistani mobile in 03XXXXXXXXX, 923XXXXXXXXX, +923XXXXXXXXX or 00923XXXXXXXXX form */
export function normalizePhone(value: string): string | null {
  const digits = value.replace(/[\s()-]/g, "");
  const match = /^(?:\+92|0092|92|0)(3\d{9})$/.exec(digits);
  return match ? `+92${match[1]}` : null;
}

export function validateCheckout(
  fields: CheckoutFields,
  mode: FulfilmentMode,
  usesZones: boolean,
): CheckoutErrors {
  const errors: CheckoutErrors = {};
  if (fields.name.trim().length < 2) errors.name = "Enter your full name.";
  if (!fields.phone.trim()) errors.phone = "Enter your mobile number.";
  else if (!normalizePhone(fields.phone))
    errors.phone = "Enter a Pakistani mobile number, like 0300 1234567.";
  if (mode === "delivery") {
    if (!fields.area.trim())
      errors.area = usesZones ? "Choose your delivery area." : "Enter your delivery area.";
    if (fields.address.trim().length < 5) errors.address = "Enter your house and street.";
  }
  return errors;
}
