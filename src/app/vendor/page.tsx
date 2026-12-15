import { db } from "@/lib/db";
import { redirect } from "next/navigation";
import { requireUserPage } from "@/lib/auth_guard";
import { formatMoney, statusLabel } from "@/lib/constants";
import { Stat, StatusBadge, DashNav, DashShell } from "@/components/ui";
import { vendorAvailableBalance } from "@/lib/ledger";
import { moneyNum } from "@/lib/money";
import { Prisma } from "@prisma/client";
import Link from "next/link";

export const dynamic = "force-dynamic";
export const metadata = { title: "Vendor Dashboard" };

export default async function VendorOverview() {
  const session = await requireUserPage("/vendor");
  const vendor = await db.vendorProfile.findUnique({
    where: { userId: session.user.id },
    include: { shop: true },
  });
  if (!vendor) redirect("/onboarding?type=vendor");

  const shop = vendor.shop;
  const [orders, products, topProducts] = await Promise.all([
    db.vendorOrder.findMany({ where: { vendorProfileId: vendor.id }, orderBy: { createdAt: "desc" }, take: 8, include: { order: { select: { orderNumber: true, status: true, createdAt: true } } } }),
    db.product.findMany({ where: { vendorProfileId: vendor.id }, take: 100, select: { status: true } }),
    db.orderItem.findMany({
      where: { vendorOrder: { vendorProfileId: vendor.id } },
      include: { vendorOrder: { select: { status: true } } },
    }),
  ]);

  const orderIds = orders.map((o) => o.orderId);
  const snapshots = orderIds.length
    ? await db.commissionSnapshot.findMany({ where: { vendorProfileId: vendor.id, orderId: { in: orderIds } } })
    : [];
  const feeByOrderId = new Map(snapshots.filter((s) => s.orderId).map((s) => [s.orderId as string, s.commissionAmount]));

  const paidOrders = orders.filter((o) => o.status !== "PENDING_PAYMENT");
  const revenue = topProducts
    .filter((i) => i.vendorOrder.status !== "PENDING_PAYMENT")
    .reduce((s, i) => s.plus(i.total), new Prisma.Decimal(0));
  const commission = paidOrders.reduce((s, o) => {
    const fee = o.orderId ? feeByOrderId.get(o.orderId) : undefined;
    return fee ? s.plus(fee) : s;
  }, new Prisma.Decimal(0));
  const balance = await vendorAvailableBalance(vendor.id);
  const pendingCount = orders.filter((o) => o.status === "PENDING" || o.status === "PROCESSING").length;
  const pendingProducts = products.filter((p) => p.status === "PENDING_REVIEW").length;

  return (
    <DashShell
      nav={<DashNav base={`${vendor.businessName} — Infinity Link vendor`} active="/vendor" items={[
        { href: "/vendor", label: "Overview" },
        { href: "/vendor/products", label: "Products", badge: pendingProducts || undefined },
        { href: "/vendor/orders", label: "Orders", badge: pendingCount || undefined },
        { href: "/vendor/earnings", label: "Earnings & withdrawals" },
        { href: "/messages", label: "Messages" },
        { href: "/account", label: "My account" },
      ]} />}
      active="/vendor"
      base="Vendor"
      title="Vendor Overview"
    >
      <section className="mb-6 flex flex-wrap items-center gap-4 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex h-20 w-20 items-center justify-center rounded-2xl bg-gradient-to-br from-[#0B1F3A] to-[#0F766E] text-2xl font-bold text-white">{vendor.businessName.slice(0,1).toUpperCase()}</div>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-teal-700">Vendor workspace</p>
          <h2 className="mt-1 text-xl font-bold text-navy-900">{shop?.name ?? vendor.businessName}</h2>
          <p className="mt-1 text-sm text-slate-500">{vendor.businessName} · Manage products, orders and shop performance.</p>
        </div>
        <span className={`rounded-full px-3 py-1.5 text-xs font-semibold ${vendor.status === "APPROVED" ? "bg-teal-50 text-teal-700" : "bg-amber-50 text-amber-700"}`}>{statusLabel(vendor.status)}</span>
      </section>
      {vendor.status !== "APPROVED" ? (
        <div className="card-il p-6 bg-amber-50 border-amber-200">
          <div className="font-bold text-navy-900">Application status: {statusLabel(vendor.status)}</div>
          <p className="text-sm text-slate-600 mt-1">
            Your shop {shop?.name ?? ""} is under review by the Infinity Link team. Once approved you can publish products and receive orders.
            Registration was free — no subscription is required.
          </p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <Stat label="Gross sales (paid)" value={formatMoney(revenue)} sub="excludes pending payment" />
            <Stat accent label="Available balance" value={formatMoney(Math.max(0, moneyNum(balance)))} sub="commission already deducted" />
            <Stat label="Platform commission" value={formatMoney(commission)} sub="on recent orders" />
            <Stat label="Shop" value={shop?.name ?? "—"} sub={vendor.verified ? "verified" : "unverified"} />
          </div>

          <div className="flex gap-2 mt-4 mb-6">
            <Link href="/vendor/products" className="btn-il btn-primary">Manage products</Link>
            <Link href="/vendor/orders" className="btn-il btn-outline">Process orders</Link>
          </div>

          <h2 className="text-lg font-bold text-navy-900 mb-3">Recent orders</h2>
          <div className="card-il divide-y divide-slate-100">
            {orders.length === 0 && <div className="p-4 text-sm text-slate-500">No orders yet.</div>}
            {orders.map((vo) => {
              const fee = vo.orderId ? feeByOrderId.get(vo.orderId) : undefined;
              return (
                <div key={vo.id} className="flex flex-wrap items-center gap-2 px-4 py-3 text-sm">
                  <span className="font-semibold text-navy-900">{vo.subOrderNumber}</span>
                  <span className="text-xs text-slate-500">via order {vo.order.orderNumber}</span>
                  <span className="ml-auto"><StatusBadge status={vo.status} /></span>
                  <span className="font-bold text-navy-900 w-28 text-right">{formatMoney(vo.subtotal)}</span>
                  <span className="text-xs text-teal-600 w-24 text-right">-{formatMoney(fee ?? 0)} fee</span>
                </div>
              );
            })}
          </div>
        </>
      )}
    </DashShell>
  );
}
