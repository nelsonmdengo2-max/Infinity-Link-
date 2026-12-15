import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { notFound, redirect } from "next/navigation";
import { formatMoney } from "@/lib/constants";
import type { MoneyInput } from "@/lib/money";
import { PayClient } from "./pay-client";

export const dynamic = "force-dynamic";

/** Unified payment page for orders and bookings. */
export default async function PayPage({ params, searchParams }: { params: Promise<{ ref: string }>; searchParams: Promise<{ intent?: string; type?: string }> }) {
  const session = await requireUser();
  const { ref } = await params;
  const { intent, type } = await searchParams;

  let title = "";
  let amount: MoneyInput = 0;
  const backLink = "/account";

  if (type === "booking") {
    const b = await db.booking.findUnique({ where: { bookingNumber: ref }, include: { professional: true, service: true } });
    if (!b || b.customerId !== session.user.id) notFound();
    title = `Booking ${b.bookingNumber} — ${b.service?.title ?? "Professional service"}`;
    amount = b.agreedAmount;
  } else {
    const o = await db.order.findUnique({ where: { orderNumber: ref } });
    if (!o || o.userId !== session.user.id) notFound();
    if (o.status !== "PENDING_PAYMENT") redirect(`/orders/${o.orderNumber}`);
    title = `Order ${o.orderNumber}`;
    amount = o.total;
  }

  const intentRow = intent ? await db.paymentIntent.findUnique({ where: { reference: intent } }) : null;

  return (
    <div className="container-il py-8 max-w-lg">
      <div className="card-il p-6">
        <h1 className="text-lg font-bold text-navy-900">Complete payment</h1>
        <p className="text-sm text-slate-500 mt-1">{title}</p>
        <div className="mt-4 text-3xl font-extrabold text-brand-600">{formatMoney(amount)}</div>
        <p className="text-xs text-slate-400 mt-1">
          Payment reference: {intentRow?.reference ?? ref} • Central platform payment (commission settled server-side)
        </p>
        <PayClient intentReference={intentRow?.reference ?? null} orderRef={ref} bookingType={type === "booking"} />
        <a href={backLink} className="block text-center text-sm text-slate-500 mt-4 hover:text-brand-600">← Back to dashboard</a>
      </div>
    </div>
  );
}
