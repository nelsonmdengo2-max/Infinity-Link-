import { db } from "@/lib/db";
import { redirect } from "next/navigation";
import { requireUserPage } from "@/lib/auth_guard";
import { formatMoney, statusLabel } from "@/lib/constants";
import { Stat, StatusBadge, DashNav, DashShell } from "@/components/ui";
import { vendorAvailableBalance, totalNetForVendor } from "@/lib/ledger";
import { moneyNum } from "@/lib/money";
import { Prisma } from "@prisma/client";

export const dynamic = "force-dynamic";
export const metadata = { title: "Vendor Earnings" };

function ratePct(rate: Prisma.Decimal | string): string {
  const n = Number(rate) * 100;
  return `${Number.isInteger(n) ? n.toFixed(0) : n.toFixed(2)}%`;
}

export default async function VendorEarnings() {
  const session = await requireUserPage("/vendor/earnings");
  const vendor = await db.vendorProfile.findUnique({ where: { userId: session.user.id } });
  if (!vendor) redirect("/onboarding?type=vendor");

  const [snapshots, payouts, balance, earned, vendorRule, globalRule] = await Promise.all([
    db.commissionSnapshot.findMany({ where: { vendorProfileId: vendor.id }, orderBy: { createdAt: "desc" }, take: 20 }),
    db.payout.findMany({ where: { profileType: "VENDOR", profileId: vendor.id }, orderBy: { createdAt: "desc" }, take: 10 }),
    vendorAvailableBalance(vendor.id),
    totalNetForVendor(vendor.id),
    db.commissionRule.findFirst({ where: { active: true, scope: "VENDOR", refId: vendor.id }, orderBy: { effectiveFrom: "desc" } }),
    db.commissionRule.findFirst({ where: { active: true, scope: "GLOBAL", refId: "PRODUCT" }, orderBy: { effectiveFrom: "desc" } }),
  ]);

  const rules = [vendorRule, globalRule].filter((r) => r !== null);

  const gross = snapshots.reduce((s, sn) => s.plus(sn.grossAmount), new Prisma.Decimal(0));
  const commission = snapshots.reduce((s, sn) => s.plus(sn.commissionAmount), new Prisma.Decimal(0));

  return (
    <DashShell
      nav={<DashNav base={`${vendor.businessName} — vendor`} active="/vendor/earnings" items={[
        { href: "/vendor", label: "Overview" },
        { href: "/vendor/products", label: "Products" },
        { href: "/vendor/orders", label: "Orders" },
        { href: "/vendor/earnings", label: "Earnings & withdrawals" },
        { href: "/messages", label: "Messages" },
      ]} />}
      active="/vendor/earnings"
      base="Vendor"
      title="Earnings & Commission Statements"
    >
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Stat label="Gross sales" value={formatMoney(gross)} />
        <Stat label="Platform commission" value={formatMoney(commission)} />
        <Stat accent label="Available balance" value={formatMoney(Math.max(0, moneyNum(balance)))} sub="withdraw from /account" />
        <Stat label="Net eligible earnings" value={formatMoney(earned)} />
      </div>

      <h2 className="text-lg font-bold text-navy-900 mt-6 mb-2">Your commission rate</h2>
      <div className="card-il p-4 text-sm">
        {rules.length === 0 && <div className="text-slate-500">No custom rate — platform default applies.</div>}
        {rules.map((r) => (
          <div key={r.id} className="flex justify-between py-1 border-b border-slate-50 last:border-0">
            <span className="text-slate-600">{r.scope === "VENDOR" ? "Your individual rate" : "Platform global rate"}</span>
            <span className="font-bold text-navy-900">{ratePct(r.rate)}</span>
          </div>
        ))}
        <p className="text-xs text-slate-400 mt-2">Commission is calculated server-side at payment time and stored as an immutable snapshot per order. Priority: individual → category → global.</p>
      </div>

      <h2 className="text-lg font-bold text-navy-900 mt-6 mb-2">Commission statements</h2>
      <div className="card-il overflow-x-auto">
        <table className="w-full text-sm min-w-[560px]">
          <thead>
            <tr className="text-left text-xs uppercase tracking-wide text-slate-500 border-b border-slate-200">
              <th className="px-4 py-2.5">Vendor order</th>
              <th className="px-4 py-2.5">Gross</th>
              <th className="px-4 py-2.5">Rate</th>
              <th className="px-4 py-2.5">Commission</th>
              <th className="px-4 py-2.5">Net</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {snapshots.length === 0 && <tr><td colSpan={5} className="px-4 py-6 text-center text-slate-500">No settled sales yet.</td></tr>}
            {snapshots.map((sn) => (
              <tr key={sn.id}>
                <td className="px-4 py-2.5 font-semibold text-navy-900">{sn.orderId ? `${sn.orderId.slice(0, 8)}…` : "—"}</td>
                <td className="px-4 py-2.5">{formatMoney(sn.grossAmount)}</td>
                <td className="px-4 py-2.5">{ratePct(sn.commissionRate)}</td>
                <td className="px-4 py-2.5 text-red-600">-{formatMoney(sn.commissionAmount)}</td>
                <td className="px-4 py-2.5 font-bold text-navy-900">{formatMoney(sn.netAmount)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h2 className="text-lg font-bold text-navy-900 mt-6 mb-2">Withdrawal history</h2>
      <div className="card-il divide-y divide-slate-100">
        {payouts.length === 0 && <div className="p-4 text-sm text-slate-500">No withdrawals yet.</div>}
        {payouts.map((w) => (
          <div key={w.id} className="flex flex-wrap items-center gap-2 px-4 py-3 text-sm">
            <span className="font-semibold text-navy-900">{statusLabel(w.status)}</span>
            <span className="text-xs text-slate-500">{w.method}</span>
            <span className="ml-auto"><StatusBadge status={w.status} /></span>
            <span className="font-bold text-navy-900 w-28 text-right">{formatMoney(w.amount)}</span>
            <span className="text-xs text-slate-400 w-full md:w-auto">{new Date(w.createdAt).toLocaleDateString("en-GB")}</span>
          </div>
        ))}
      </div>
    </DashShell>
  );
}
