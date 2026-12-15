import { db } from "@/lib/db";
import { requireUserPage } from "@/lib/auth_guard";
import { redirect } from "next/navigation";
import { formatMoney, ADMIN_ROLES } from "@/lib/constants";
import { Stat, DashNav, DashShell } from "@/components/ui";
import type { Prisma } from "@prisma/client";
import Link from "next/link";

export const dynamic = "force-dynamic";
export const metadata = { title: "Admin" };

function ratePct(rate: Prisma.Decimal | string): string {
  const n = Number(rate) * 100;
  return `${Number.isInteger(n) ? n.toFixed(0) : n.toFixed(2)}%`;
}

export default async function AdminOverview() {
  const session = await requireUserPage("/admin");
  const isSuper = session.roles.includes("SUPER_ADMIN");
  if (!isSuper) {
    const ok = ADMIN_ROLES.some((r) => session.roles.includes(r));
    if (!ok) redirect("/account");
  }

  const [customers, vendorsApproved, vendorsPending, prosApproved, prosPending, productsPublished, ordersPaid, bookingsPaid] = await Promise.all([
    db.user.count(),
    db.vendorProfile.count({ where: { status: "APPROVED" } }),
    db.vendorProfile.count({ where: { status: "PENDING_APPROVAL" } }),
    db.professionalProfile.count({ where: { status: "APPROVED" } }),
    db.professionalProfile.count({ where: { status: "PENDING_APPROVAL" } }),
    db.product.count({ where: { status: "PUBLISHED" } }),
    db.order.count({ where: { status: { notIn: ["PENDING_PAYMENT", "CANCELLED"] } } }),
    db.booking.count({ where: { status: { notIn: ["PENDING", "PAYMENT_PENDING", "CANCELLED"] } } }),
  ]);

  const [payments, snapshots, pendingComm, refunds, payouts, pendingVendorsList, pendingProsList, pendingProductsList, withdrawalsPending] = await Promise.all([
    db.payment.aggregate({ where: { status: "CONFIRMED" }, _sum: { amount: true } }),
    db.commissionSnapshot.aggregate({ _sum: { commissionAmount: true } }),
    db.commissionSnapshot.aggregate({ where: { order: { paymentStatus: { not: "PAID" } } }, _sum: { commissionAmount: true } }),
    db.refund.aggregate({ where: { status: "PROCESSED" }, _sum: { amount: true } }),
    db.payout.aggregate({ where: { status: "PAID" }, _sum: { amount: true } }),
    db.vendorProfile.findMany({ where: { status: "PENDING_APPROVAL" }, take: 5, include: { user: { select: { name: true } } } }),
    db.professionalProfile.findMany({ where: { status: "PENDING_APPROVAL" }, take: 5, include: { user: { select: { name: true } } } }),
    db.product.findMany({ where: { status: "PENDING_REVIEW" }, take: 5, select: { title: true, slug: true } }),
    db.payout.count({ where: { status: { in: ["REQUESTED", "UNDER_REVIEW"] } } }),
  ]);

  const gtv = payments._sum.amount;
  const commission = snapshots._sum.commissionAmount;
  const globalRules = await db.commissionRule.findMany({ where: { scope: "GLOBAL", active: true } });

  return (
    <DashShell
      nav={<DashNav base="Infinity Link platform administration" active="/admin" items={[
        { href: "/admin", label: "Overview" },
        { href: "/admin/approvals", label: "Approvals", badge: (vendorsPending + prosPending) || undefined },
        { href: "/admin/users", label: "Users & vendors" },
        { href: "/admin/commission-rules", label: "Commission rules" },
        { href: "/admin/finance", label: "Finance", badge: withdrawalsPending || undefined },
      ]} />}
      active="/admin"
      base="Admin"
      title="Super Admin Overview"
    >
      <section className="mb-6 overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
        <div className="relative isolate overflow-hidden bg-gradient-to-br from-[#07172B] via-[#12365A] to-[#0F766E] px-6 py-7 text-white md:px-8">
          <div aria-hidden="true" className="absolute -right-12 -top-24 h-64 w-64 rounded-full border-[34px] border-white/5" />
          <div className="relative flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.22em] text-teal-200">Platform control centre</p>
              <h2 className="mt-2 text-2xl font-bold tracking-tight md:text-3xl">Welcome to Admin Workspace</h2>
              <p className="mt-2 max-w-xl text-sm leading-6 text-white/70">Monitor marketplace performance, review applications and manage platform operations.</p>
            </div>
            <div className="rounded-2xl border border-white/15 bg-white/10 px-4 py-3 backdrop-blur-sm">
              <p className="text-[11px] uppercase tracking-wider text-teal-100">Access level</p>
              <p className="mt-1 text-sm font-bold">{isSuper ? "Super Administrator" : "Platform Administrator"}</p>
            </div>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3 p-4 md:grid-cols-4 md:px-6">
          <div className="rounded-xl bg-slate-50 p-3"><p className="text-xs text-slate-500">Total members</p><p className="mt-1 text-lg font-bold text-slate-900">{customers.toLocaleString("en-US")}</p></div>
          <div className="rounded-xl bg-slate-50 p-3"><p className="text-xs text-slate-500">Pending approvals</p><p className="mt-1 text-lg font-bold text-slate-900">{vendorsPending + prosPending}</p></div>
          <div className="rounded-xl bg-slate-50 p-3"><p className="text-xs text-slate-500">Products live</p><p className="mt-1 text-lg font-bold text-slate-900">{productsPublished}</p></div>
          <div className="rounded-xl bg-slate-50 p-3"><p className="text-xs text-slate-500">Open finance reviews</p><p className="mt-1 text-lg font-bold text-slate-900">{withdrawalsPending}</p></div>
        </div>
      </section>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4 mb-4">
        <Stat label="Gross transaction value" value={formatMoney(gtv)} sub="all successful payments" />
        <Stat accent label="Platform commission" value={formatMoney(commission)} sub="net revenue (10% products / 15% services)" />
        <Stat label="Pending commission" value={formatMoney(pendingComm._sum.commissionAmount)} sub="unpaid orders" />
        <Stat label="Payouts sent" value={formatMoney(payouts._sum.amount)} sub={`refunds ${formatMoney(refunds._sum.amount)}`} />
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-2 xl:grid-cols-4 mb-6">
        <Stat label="Users" value={customers} />
        <Stat label="Approved vendors" value={vendorsApproved} sub={`${vendorsPending} pending`} />
        <Stat label="Approved pros" value={prosApproved} sub={`${prosPending} pending`} />
        <Stat label="Published products" value={productsPublished} sub={`${ordersPaid} orders • ${bookingsPaid} bookings`} />
      </div>

      <div className="card-il mb-6 rounded-2xl p-5 text-sm shadow-sm">
        <div className="font-bold text-navy-900 mb-2">Active global commission rules</div>
        {globalRules.length === 0 && <div className="text-slate-500">No global rules — defaults 10% products, 15% services apply.</div>}
        {globalRules.map((r) => (
          <div key={r.id} className="flex justify-between py-1 border-b border-slate-50 last:border-0">
            <span className="text-slate-600">{r.refId === "SERVICE" ? "Professional services" : "Product sales"}</span>
            <span className="font-bold text-navy-900">{ratePct(r.rate)}</span>
          </div>
        ))}
        <Link href="/admin/commission-rules" className="text-brand-600 font-semibold text-sm inline-block mt-2">Manage rules →</Link>
      </div>

      <div className="mb-3"><h2 className="text-sm font-bold text-navy-900">Needs your attention</h2><p className="text-xs text-slate-500">Items waiting for review</p></div>
      <div className="grid md:grid-cols-3 gap-4">
        <QueueCard title="Vendor applications" items={pendingVendorsList.map((v) => `${v.businessName} — ${v.user.name}`)} href="/admin/approvals" />
        <QueueCard title="Professional applications" items={pendingProsList.map((p) => `${p.displayName} — ${p.user.name}`)} href="/admin/approvals" />
        <QueueCard title="Products to moderate" items={pendingProductsList.map((p) => p.title)} href="/admin/approvals" />
      </div>
    </DashShell>
  );
}

function QueueCard({ title, items, href }: { title: string; items: string[]; href: string }) {
  return (
    <div className="card-il rounded-2xl p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md">
      <div className="flex items-center justify-between mb-2">
        <div className="font-bold text-navy-900 text-sm">{title}</div>
        <Link href={href} className="text-xs font-semibold text-brand-600">Review →</Link>
      </div>
      {items.length === 0 ? <div className="text-xs text-slate-500">Queue empty ✓</div> : (
        <ul className="text-xs text-slate-600 space-y-1">{items.slice(0, 4).map((i) => <li key={i}>• {i}</li>)}</ul>
      )}
    </div>
  );
}
