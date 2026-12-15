import { db } from "@/lib/db";
import { requireUserPage } from "@/lib/auth_guard";
import { formatMoney } from "@/lib/constants";
import { StatusBadge, DashNav, DashShell } from "@/components/ui";
import { vendorAvailableBalance, professionalAvailableBalance } from "@/lib/ledger";
import { LedgerView, WithdrawalActions } from "./finance-actions";
import { Suspense } from "react";

export const dynamic = "force-dynamic";
export const metadata = { title: "Finance" };

export default async function AdminFinance() {
  await requireUserPage("/admin/finance");
  const [accounts, txns, payouts, vendors, pros] = await Promise.all([
    db.financialAccount.findMany({ orderBy: { code: "asc" } }),
    db.ledgerTransaction.findMany({ orderBy: { createdAt: "desc" }, take: 25, include: { entries: true } }),
    db.payout.findMany({ orderBy: { createdAt: "desc" }, take: 25 }),
    db.vendorProfile.findMany({ where: { status: "APPROVED" }, select: { id: true, businessName: true } }),
    db.professionalProfile.findMany({ where: { status: "APPROVED" }, select: { id: true, displayName: true } }),
  ]);
  const vendorNames = new Map(vendors.map((v) => [v.id, v.businessName]));
  const proNames = new Map(pros.map((p) => [p.id, p.displayName]));
  const balances = await Promise.all([
    ...vendors.map(async (v) => ({ label: `Vendor: ${v.businessName}`, amount: await vendorAvailableBalance(v.id) })),
    ...pros.map(async (p) => ({ label: `Pro: ${p.displayName}`, amount: await professionalAvailableBalance(p.id) })),
  ]);

  return (
    <DashShell
      nav={<DashNav base="Infinity Link administration" active="/admin/finance" items={[
        { href: "/admin", label: "Overview" },
        { href: "/admin/approvals", label: "Approvals" },
        { href: "/admin/users", label: "Users & vendors" },
        { href: "/admin/commission-rules", label: "Commission rules" },
        { href: "/admin/finance", label: "Finance" },
      ]} />}
      active="/admin/finance"
      base="Admin"
      title="Finance — Ledger, Withdrawals & Reconciliation"
    >
      <p className="text-sm text-slate-500 mb-4">
        Immutable double-entry ledger. Posted entries are never edited or deleted — corrections are made with reversal entries. Every commission-bearing transaction flows through PAYMENT_CLEARING into payables and PLATFORM_COMMISSION.
      </p>

      <div className="grid md:grid-cols-2 gap-4 mb-6">
        <div className="card-il p-4">
          <div className="font-bold text-navy-900 text-sm mb-2">Financial accounts</div>
          <table className="w-full text-sm">
            <tbody className="divide-y divide-slate-100">
              {accounts.map((a) => (
                <tr key={a.id}>
                  <td className="py-1.5 font-medium text-navy-900">{a.code}</td>
                  <td className="py-1.5 text-xs text-slate-500">{a.name}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="card-il p-4">
          <div className="font-bold text-navy-900 text-sm mb-2">Party payable balances (available to withdraw)</div>
          {balances.every((b) => b.amount.isZero()) && <div className="text-xs text-slate-500">No outstanding payables.</div>}
          {balances.filter((b) => !b.amount.isZero()).map((b) => (
            <div key={b.label} className="flex justify-between py-1 text-sm border-b border-slate-50 last:border-0">
              <span className="text-slate-600">{b.label}</span>
              <span className="font-bold text-navy-900">{formatMoney(b.amount)}</span>
            </div>
          ))}
        </div>
      </div>

      <h2 className="text-lg font-bold text-navy-900 mb-3">Withdrawals</h2>
      <div className="card-il overflow-x-auto mb-8">
        <table className="w-full text-sm min-w-[720px]">
          <thead>
            <tr className="text-left text-xs uppercase tracking-wide text-slate-500 border-b border-slate-200">
              <th className="px-4 py-2.5">Reference</th>
              <th className="px-4 py-2.5">User</th>
              <th className="px-4 py-2.5">Type</th>
              <th className="px-4 py-2.5">Amount</th>
              <th className="px-4 py-2.5">Fee</th>
              <th className="px-4 py-2.5">Status</th>
              <th className="px-4 py-2.5">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {payouts.length === 0 && <tr><td colSpan={7} className="px-4 py-6 text-center text-slate-500">No withdrawal requests.</td></tr>}
            {payouts.map((w) => (
              <tr key={w.id}>
                <td className="px-4 py-2.5 font-semibold text-navy-900">{`${w.id.slice(0, 8)}…`}</td>
                <td className="px-4 py-2.5">{(w.profileType === "VENDOR" ? vendorNames.get(w.profileId) : proNames.get(w.profileId)) ?? "—"}</td>
                <td className="px-4 py-2.5 text-xs">{w.profileType} • {w.method}</td>
                <td className="px-4 py-2.5 font-bold">{formatMoney(w.amount)}</td>
                <td className="px-4 py-2.5 text-slate-500">—</td>
                <td className="px-4 py-2.5"><StatusBadge status={w.status} /></td>
                <td className="px-4 py-2.5"><WithdrawalActions withdrawalId={w.id} status={w.status} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h2 className="text-lg font-bold text-navy-900 mb-3">Recent ledger transactions</h2>
      <Suspense fallback={null}>
        <LedgerView />
      </Suspense>
      <div className="card-il divide-y divide-slate-100">
        {txns.map((t) => (
          <div key={t.id} className="px-4 py-3">
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="font-semibold text-navy-900">{t.reference}</span>
              <span className="chip-il bg-brand-50 text-brand-700">{t.status}</span>
              <span className="text-xs text-slate-500">{t.description}</span>
              <span className="ml-auto text-xs text-slate-400">{new Date(t.createdAt).toLocaleString("en-GB")}</span>
            </div>
            {t.entries.map((e) => (
              <div key={e.id} className="text-xs text-slate-500 mt-1 flex flex-wrap gap-x-3">
                <span>{e.side === "DEBIT" ? "DR" : "CR"} {e.accountCode}</span>
                <span className="font-semibold text-navy-900">{formatMoney(e.amount)}</span>
              </div>
            ))}
          </div>
        ))}
      </div>
    </DashShell>
  );
}
