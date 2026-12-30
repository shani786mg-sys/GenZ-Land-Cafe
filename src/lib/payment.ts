import type { PaymentMethodId } from "@/lib/types";

/** Not in a client module, because the printed receipt is made on the server. */
export const paymentLabels: Record<PaymentMethodId, string> = {
  CASH_ON_DELIVERY: "Cash on Delivery",
  CASH_AT_PICKUP: "Cash at Pickup",
  CARD: "Card",
  JAZZCASH: "JazzCash",
  EASYPAISA: "Easypaisa",
};
