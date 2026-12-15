import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { notFound } from "next/navigation";
import { formatMoney, statusLabel } from "@/lib/constants";
import { moneyNum } from "@/lib/money";
import { StatusBadge, Money } from "@/components/ui";

export const dynamic = "force-dynamic";

export default async function OrderDetailPage({ params }: { params: Promise<{ ref: string }> }) {
  const session = await requireUser();
  const { ref } = await params;
  const order = await db.order.findUnique({
    where: { orderNumber: ref },
    include: {
      vendorOrders: { include: { vendorProfile: true, items: true, delivery: { include: { events: { orderBy: { createdAt: "desc" } } } } } },
      paymentIntents: true,
    },
  });
  if (!order || order.userId !== session.user.id) notFound();

  return (
    <div className="container-il py-6 max-w-4xl">
      <div className="flex items-center justify-between flex-wrap gap-2 mb-1">
        <h1 className="text-xl font-bold text-navy-900">Order {order.orderNumber}</h1>
        <StatusBadge status={order.status} />
      </div>
      <p className="text-sm text-slate-500">Placed {order.createdAt.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}</p>

      {order.status === "PENDING_PAYMENT" && (
        <a href={`/orders/${order.orderNumber}/pay`} className="btn-il btn-accent mt-4">Complete payment ({formatMoney(order.total)})</a>
      )}

      {order.vendorOrders.map((vo) => (
        <div key={vo.id} className="card-il mt-4 overflow-hidden">
          <div className="px-4 py-2.5 bg-brand-50 border-b border-brand-100 flex items-center justify-between">
            <span className="font-semibold text-navy-900 text-sm">{vo.vendorProfile.businessName}</span>
            <span className="flex items-center gap-2 text-xs text-slate-500">{vo.subOrderNumber} <StatusBadge status={vo.status} /></span>
          </div>
          {vo.items.map((it) => (
            <div key={it.id} className="flex justify-between px-4 py-2 border-b border-slate-100 text-sm">
              <span className="text-slate-600">{it.title} × {it.quantity}</span>
              <span className="font-medium">{formatMoney(it.total)}</span>
            </div>
          ))}
          <div className="px-4 py-2 text-xs text-slate-500 flex justify-between"><span>Delivery ({vo.deliveryMethod === "VENDOR_MANAGED" ? "vendor-managed" : "platform-managed"})</span><span>{moneyNum(vo.deliveryFee) === 0 ? "Free" : formatMoney(vo.deliveryFee)}</span></div>
          <div className="px-4 py-2 text-sm font-bold text-navy-900 flex justify-between bg-slate-50"><span>Sub-order total</span><span>{formatMoney(moneyNum(vo.subtotal) + moneyNum(vo.deliveryFee))}</span></div>
          {vo.delivery && (
            <div className="px-4 py-3 border-t border-slate-100">
              <div className="text-xs font-semibold text-slate-500 uppercase mb-1">Delivery tracking — {statusLabel(vo.delivery.status)}</div>
              {vo.delivery.events.length > 0 && (
                <ol className="text-xs text-slate-500 space-y-0.5">
                  {vo.delivery.events.map((ev) => (
                    <li key={ev.id}>{new Date(ev.createdAt).toLocaleString("en-GB")} — {statusLabel(ev.status)}{ev.note ? `: ${ev.note}` : ""}</li>
                  ))}
                </ol>
              )}
            </div>
          )}
        </div>
      ))}

      <div className="card-il p-4 mt-4">
        <div className="flex justify-between text-sm py-1"><span className="text-slate-500">Subtotal</span><Money amount={order.subtotal} /></div>
        <div className="flex justify-between text-sm py-1"><span className="text-slate-500">Delivery</span><Money amount={order.deliveryFee} /></div>
        <div className="flex justify-between font-bold text-navy-900 py-1.5 border-t border-slate-100 mt-1"><span>Total</span><Money amount={order.total} /></div>
        {order.paymentIntents.length > 0 && (
          <div className="mt-3 text-xs text-slate-500">
            {order.paymentIntents.map((p) => (
              <div key={p.id} className="flex justify-between py-0.5">
                <span>{p.provider} • {p.reference}</span><span className="font-semibold text-teal-600">{p.status}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
