import type { Metadata } from "next";
import Image from "next/image";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import logo from "@/assets/brand/logo-print.png";
import { PrintButton } from "@/components/admin/print-button";
import { site } from "@/config/site";
import { formatDateTime } from "@/lib/admin/dates";
import { paymentNames, statusNames } from "@/lib/admin/order-stage";
import type { StaffOrder } from "@/lib/admin/types";
import { paymentLabels } from "@/lib/payment";
import { formatPrice } from "@/lib/pricing";
import { ApiError } from "@/server/http";
import { getStaffOrder } from "@/server/orders";
import { currentAdmin } from "@/server/portal";

export const metadata: Metadata = { title: "Print" };

type Props = { params: Promise<{ kind: string; id: string }> };

/** 80 mm paper. The kitchen ticket has no prices, payment or customer details. */
export default async function PrintPage({ params }: Props) {
  const { kind, id } = await params;
  const admin = await currentAdmin();
  if (!admin) redirect("/admin/login");
  const needed = kind === "receipt" ? "orders.amounts" : kind === "kitchen" ? "orders.read" : null;
  if (!needed || !admin.permissions.has(needed) || !z.uuid().safeParse(id).success) notFound();
  const order = await getStaffOrder(admin, id).catch((error: unknown) => {
    if (error instanceof ApiError && error.status === 404) notFound();
    throw error;
  });
  return (
    <main id="main" className="print-page">
      <PrintButton />
      <article className="paper">{kind === "receipt" ? <Receipt order={order} /> : <KitchenTicket order={order} />}</article>
    </main>
  );
}

const Row = ({ label, value }: { label: string; value: string }) => (
  <div className="flex justify-between gap-3">
    <dt>{label}</dt>
    <dd className="price">{value}</dd>
  </div>
);

function Receipt({ order }: { order: StaffOrder }) {
  const { totals, payment, customer } = order;
  const ended = order.status === "CANCELLED" || order.status === "REJECTED";
  return (
    <>
      <Image src={logo} alt={site.name} unoptimized loading="eager" className="mx-auto h-auto w-[34mm]" />
      <p className="mt-2 text-center text-[11px] leading-snug">
        {site.address.street}, {site.address.locality}, {site.address.city}
        <br />
        {site.phone.display}
      </p>
      <hr />
      <p className="text-lg font-extrabold">{order.reference}</p>
      <p>{formatDateTime(order.placedAt)}</p>
      <p>{order.mode === "pickup" ? "Pickup" : `Delivery, ${order.zoneName}`}</p>
      {ended && <p className="mt-1 text-base font-extrabold uppercase">{statusNames[order.status]}</p>}
      {customer && !customer.removed && (
        <p className="mt-1 break-words">
          {customer.name}, {customer.phone.replace(/^\+92(\d{3})/, "0$1 ")}
          {customer.address && (
            <>
              <br />
              {[customer.address, customer.addressDetails].filter(Boolean).join(", ")}
            </>
          )}
        </p>
      )}
      <hr />
      <ul className="space-y-1.5">
        {order.items.map((item, i) => (
          <li key={i} className="flex gap-2">
            <span className="price">{item.quantity}×</span>
            <span className="min-w-0 flex-1">
              <span className="font-bold">{item.name}</span>
              {item.detail && <span className="block text-[11px] leading-snug">{item.detail}</span>}
            </span>
            {item.lineTotal !== null && <span className="price">{formatPrice(item.lineTotal)}</span>}
          </li>
        ))}
      </ul>
      <hr />
      {totals && (
        <dl>
          <Row label="Subtotal" value={formatPrice(totals.subtotal)} />
          {totals.discount > 0 && <Row label={totals.discountLabel ?? "Discount"} value={`−${formatPrice(totals.discount)}`} />}
          {order.mode === "delivery" && <Row label="Delivery charge" value={formatPrice(totals.deliveryFee)} />}
          <div className="mt-1 flex justify-between gap-3 text-lg font-extrabold">
            <dt>Total</dt>
            <dd className="price">{formatPrice(totals.total)}</dd>
          </div>
        </dl>
      )}
      {payment && (
        <p className="mt-1">
          {paymentLabels[payment.method]}. {paymentNames[payment.status]}.
        </p>
      )}
    </>
  );
}

function KitchenTicket({ order }: { order: StaffOrder }) {
  // Delivery notes can hold an address, so whoever prints one is told to ask.
  const note = order.mode === "pickup" ? order.instructions : null;
  const hidden = order.mode === "delivery" && (order.hiddenNote || order.instructions !== null);
  return (
    <>
      <p className="text-center text-xs font-bold uppercase">Kitchen</p>
      <p className="text-center text-3xl leading-tight font-extrabold">{order.reference}</p>
      <p className="text-center text-base font-bold">{order.mode === "pickup" ? "Pickup" : "Delivery"}</p>
      <p className="text-center">{formatDateTime(order.placedAt)}</p>
      <hr />
      <ul className="space-y-3 text-base">
        {order.items.map((item, i) => (
          <li key={i} className="flex gap-2">
            <span className="text-xl leading-tight font-extrabold">{item.quantity}×</span>
            <span className="min-w-0 flex-1">
              <span className="block text-lg leading-tight font-extrabold">{item.name}</span>
              {item.detail && <span className="block leading-snug">{item.detail}</span>}
              {item.instructions && (
                <span className="mt-1 block border-2 px-1.5 py-0.5 leading-snug font-bold break-words">{item.instructions}</span>
              )}
            </span>
          </li>
        ))}
      </ul>
      {(note || hidden) && (
        <>
          <hr />
          <p className="text-base font-bold break-words">{note ?? "The customer left a note. Ask the order manager."}</p>
        </>
      )}
    </>
  );
}
