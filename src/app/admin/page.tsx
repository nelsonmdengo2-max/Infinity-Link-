import { db } from "@/lib/db";
import { requireUserPage } from "@/lib/auth_guard";
import { redirect } from "next/navigation";
import { formatMoney, ADMIN_ROLES } from "@/lib/constants";
import { Stat, DashNav, DashShell } from "@/components/ui";
import { Banknote, Clock3, HardHat, Package, Percent, Store, TrendingUp, Users, Wallet } from "lucide-react";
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
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">
        <Stat icon={<Wallet className="h-4 w-4" />} label="Gross transaction value" value={formatMoney(gtv)} sub="all successful payments" />
        <Stat icon={<TrendingUp className="h-4 w-4" />} accent label="Platform commission" value={formatMoney(commission)} sub="net revenue (10% products / 15% services)" />
        <Stat icon={<Clock3 className="h-4 w-4" />} label="Pending commission" value={formatMoney(pendingComm._sum.commissionAmount)} sub="unpaid orders" />
        <Stat icon={<Banknote className="h-4 w-4" />} label="Payouts sent" value={formatMoney(payouts._sum.amount)} sub={`refunds ${formatMoney(refunds._sum.amount)}`} />
      </div>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
        <Stat icon={<Users className="h-4 w-4" />} label="Users" value={customers} />
        <Stat icon={<Store className="h-4 w-4" />} label="Approved vendors" value={vendorsApproved} sub={`${vendorsPending} pending`} />
        <Stat icon={<HardHat className="h-4 w-4" />} label="Approved pros" value={prosApproved} sub={`${prosPending} pending`} />
        <Stat icon={<Package className="h-4 w-4" />} label="Published products" value={productsPublished} sub={`${ordersPaid} orders • ${bookingsPaid} bookings`} />
      </div>

      <div className="mb-6 flex flex-wrap gap-2">
        <Link href="/admin/approvals" className="btn-il btn-primary">Review approvals</Link>
        <Link href="/admin/finance" className="btn-il btn-outline">Finance & payouts</Link>
        <Link href="/admin/users" className="btn-il btn-outline">Users & vendors</Link>
        <Link href="/admin/commission-rules" className="btn-il btn-outline"><span className="inline-flex items-center gap-1"><Percent className="h-4 w-4" /> Commission rules</span></Link>
      </div>

      <div className="card-il p-4 mb-6 text-sm">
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
    <div className="card-il p-4">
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
