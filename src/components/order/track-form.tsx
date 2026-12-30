"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { TextField } from "@/components/checkout/field";
import { button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { normalizePhone } from "@/lib/checkout-validation";
import { saveOrder } from "@/lib/orders";

export function TrackForm({ initialReference = "" }: { initialReference?: string }) {
  const router = useRouter();
  const [reference, setReference] = useState(initialReference);
  const [phone, setPhone] = useState("");
  const [errors, setErrors] = useState<{ reference?: string; phone?: string; form?: string }>({});
  const [busy, setBusy] = useState(false);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const ref = reference.trim().toUpperCase();
    const next = {
      reference: /^GZ-[0-9A-Z]{8}$/.test(ref) ? undefined : "Enter it like GZ-7KQ4M2XH.",
      phone: normalizePhone(phone) ? undefined : "Enter the mobile number you ordered with.",
    };
    setErrors(next);
    const invalid = next.reference ? "reference" : next.phone ? "phone" : null;
    if (invalid) {
      document.getElementById(invalid)?.focus();
      return;
    }
    setBusy(true);
    const result = await api<{ token: string }>("/orders/track", { body: { reference: ref, phone } });
    setBusy(false);
    if (!result.ok) return setErrors({ form: result.message });
    saveOrder({ reference: ref, token: result.data.token });
    router.push(`/order/${ref}`);
  };

  return (
    <form noValidate onSubmit={onSubmit} className="grid max-w-md gap-5">
      <TextField
        id="reference"
        label="Order reference"
        value={reference}
        placeholder="GZ-7KQ4M2XH"
        maxLength={11}
        autoComplete="off"
        autoCapitalize="characters"
        error={errors.reference}
        onChange={(e) => setReference(e.target.value)}
      />
      <TextField
        id="phone"
        label="Mobile number"
        type="tel"
        inputMode="tel"
        autoComplete="tel"
        placeholder="0300 1234567"
        maxLength={20}
        value={phone}
        error={errors.phone}
        onChange={(e) => setPhone(e.target.value)}
      />
      <button type="submit" disabled={busy} className={button("primary", "lg")}>
        {busy ? "Looking…" : "Find my order"}
      </button>
      {errors.form && (
        <p role="alert" className="text-sm text-danger">
          {errors.form}
        </p>
      )}
    </form>
  );
}
