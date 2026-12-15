import { db } from "@/lib/db";
import { redirect } from "next/navigation";
import { requireUserPage } from "@/lib/auth_guard";
import { formatMoney, DELIVERY_STATUS, statusLabel } from "@/lib/constants";
import { StatusBadge, DashNav, DashShell } from "@/components/ui";
import { DeliveryActions, FulfillButtons } from "./order-actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Vendor Orders" };

export default async function VendorOrders() {
  const session = await requireUserPage("/vendor/orders");
  const vendor = await db.vendorProfile.findUnique({ where: { userId: session.user.id } });
  if (!vendor) redirect("/onboarding?type=vendor");

  const orders = await db.vendorOrder.findMany({
    where: { vendorProfileId: vendor.id },
    orderBy: { createdAt: "desc" },
    include: {
      order: { select: { orderNumber: true, recipientName: true, phone: true, region: true, city: true, street: true } },
      items: true,
      delivery: { include: { events: { orderBy: { createdAt: "desc" }, take: 3 } } },
    },
    take: 30,
  });

  const orderIds = orders.map((o) => o.orderId);
  const snapshots = orderIds.length
    ? await db.commissionSnapshot.findMany({ where: { vendorProfileId: vendor.id, orderId: { in: orderIds } } })
    : [];
  const snapByOrderId = new Map(snapshots.filter((s) => s.orderId).map((s) => [s.orderId as string, s]));

  return (
    <DashShell
      nav={<DashNav base={`${vendor.businessName} — vendor`} active="/vendor/orders" items={[
        { href: "/vendor", label: "Overview" },
        { href: "/vendor/products", label: "Products" },
        { href: "/vendor/orders", label: "Orders" },
        { href: "/vendor/earnings", label: "Earnings & withdrawals" },
        { href: "/messages", label: "Messages" },
      ]} />}
      active="/vendor/orders"
      base="Vendor"
      title="Orders"
    >
      <p className="text-sm text-slate-500 mb-3">
        Each parent customer order is split into a vendor sub-order for your shop ({vendor.businessName}). Delivery is {orders[0]?.deliveryMethod === "PLATFORM_MANAGED" ? "platform-managed" : "vendor-managed"} — advance the delivery statuses as you dispatch.
      </p>
      {orders.length === 0 ? (
        <div className="card-il p-6 text-sm text-slate-500">No orders yet.</div>
      ) : (
        <div className="space-y-4">
          {orders.map((vo) => {
            const snap = snapByOrderId.get(vo.orderId);
            return (
              <div key={vo.id} className="card-il overflow-hidden">
                <div className="px-4 py-2.5 bg-brand-50 border-b border-brand-100 flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-navy-900 text-sm">{vo.subOrderNumber}</span>
                  <span className="text-xs text-slate-500">parent: {vo.order.orderNumber}</span>
                  <StatusBadge status={vo.status} />
                  <span className="ml-auto font-bold text-navy-900 text-sm">{formatMoney(vo.subtotal)}</span>
                  <span className="text-xs text-teal-600">commission {formatMoney(snap ? snap.commissionAmount : 0)} • net {formatMoney(snap ? snap.netAmount : vo.subtotal)}</span>
                </div>
                <div className="px-4 py-3 grid md:grid-cols-2 gap-3">
                  <div>
                    {vo.items.map((it) => (
                      <div key={it.id} className="flex justify-between text-sm py-1 border-b border-slate-50">
                        <span className="text-slate-600">{it.title} × {it.quantity}</span>
                        <span className="font-medium">{formatMoney(it.total)}</span>
                      </div>
                    ))}
                    <div className="text-xs text-slate-500 mt-1">Delivery fee: {vo.deliveryFee.isZero() ? "Free" : formatMoney(vo.deliveryFee)}</div>
                  </div>
                  <div className="text-xs text-slate-600">
                    <div className="font-semibold text-navy-900 text-sm mb-1">Deliver to</div>
                    <div>{vo.order.recipientName} • {vo.order.phone}</div>
                    <div>{vo.order.street ? `${vo.order.street}, ` : ""}{vo.order.city}</div>
                    {vo.delivery && (
                      <>
                        <div className="mt-2 font-semibold text-navy-900">Delivery: {statusLabel(vo.delivery.status)}</div>
                        {vo.delivery.events.slice(0, 2).map((ev) => (
                          <div key={ev.id} className="text-slate-500">{statusLabel(ev.status)} — {new Date(ev.createdAt).toLocaleString("en-GB")}</div>
                        ))}
                      </>
                    )}
                  </div>
                </div>
                <div className="px-4 py-3 border-t border-slate-100 flex flex-wrap gap-2">
                  {vo.status === "PENDING" && <FulfillButtons vendorOrderId={vo.id} action="process" label="Start processing" />}
                  {vo.status === "PROCESSING" && <FulfillButtons vendorOrderId={vo.id} action="ship" label="Mark shipped" />}
                  {vo.status === "SHIPPED" && <FulfillButtons vendorOrderId={vo.id} action="mark_delivered" label="Mark delivered" />}
                  {vo.status === "DELIVERED" && <FulfillButtons vendorOrderId={vo.id} action="complete" label="Complete & settle" />}
                  {vo.delivery && !["DELIVERED", "RETURNED"].includes(vo.delivery.status) && (
                    <DeliveryActions vendorOrderId={vo.id} statuses={Object.values(DELIVERY_STATUS).filter((s) => !["AWAITING_ASSIGNMENT"].includes(s))} current={vo.delivery.status} />
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </DashShell>
  );
}
