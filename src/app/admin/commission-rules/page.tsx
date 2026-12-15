import { db } from "@/lib/db";
import { requireUserPage } from "@/lib/auth_guard";
import { formatMoney } from "@/lib/constants";
import { StatusBadge, DashNav, DashShell } from "@/components/ui";
import { RuleForm, RuleActions } from "./rule-forms";
import type { Prisma } from "@prisma/client";

export const dynamic = "force-dynamic";
export const metadata = { title: "Commission Rules" };

function ratePct(rate: Prisma.Decimal | string): string {
  const n = Number(rate) * 100;
  return `${Number.isInteger(n) ? n.toFixed(0) : n.toFixed(2)}%`;
}

export default async function AdminCommissionRules() {
  await requireUserPage("/admin/commission-rules");
  const [rules, vendors, pros, cats, proCats] = await Promise.all([
    db.commissionRule.findMany({ orderBy: [{ active: "desc" }, { effectiveFrom: "desc" }] }),
    db.vendorProfile.findMany({ where: { status: "APPROVED" }, select: { id: true, businessName: true } }),
    db.professionalProfile.findMany({ where: { status: "APPROVED" }, select: { id: true, displayName: true } }),
    db.productCategory.findMany({ select: { id: true, name: true } }),
    db.professionalCategory.findMany({ select: { id: true, name: true } }),
  ]);
  const catNames = new Map(cats.map((c) => [c.id, c.name]));
  const proCatNames = new Map(proCats.map((c) => [c.id, c.name]));
  const vendorNames = new Map(vendors.map((v) => [v.id, v.businessName]));
  const proNames = new Map(pros.map((p) => [p.id, p.displayName]));

  function targetLabel(scope: string, refId: string | null): string {
    if (!refId) return "everyone";
    if (scope === "PRODUCT_CATEGORY") return catNames.get(refId) ?? "category";
    if (scope === "SERVICE_CATEGORY") return proCatNames.get(refId) ?? "category";
    if (scope === "VENDOR") return vendorNames.get(refId) ?? "vendor";
    if (scope === "PROFESSIONAL") return proNames.get(refId) ?? "pro";
    return "everyone";
  }

  return (
    <DashShell
      nav={<DashNav base="Infinity Link administration" active="/admin/commission-rules" items={[
        { href: "/admin", label: "Overview" },
        { href: "/admin/approvals", label: "Approvals" },
        { href: "/admin/users", label: "Users & vendors" },
        { href: "/admin/commission-rules", label: "Commission rules" },
        { href: "/admin/finance", label: "Finance" },
      ]} />}
      active="/admin/commission-rules"
      base="Admin"
      title="Commission Rules (Primary Revenue Engine)"
    >
      <div className="card-il p-4 text-sm mb-4">
        <div className="font-bold text-navy-900 mb-1">Rule priority</div>
        <p className="text-slate-600">Individual override (vendor/professional) → category rate → global default. Rates are stored as decimals (0.10 = 10%) and applied server-side; every transaction keeps an immutable snapshot.</p>
      </div>

      <RuleForm
        vendors={vendors.map((v) => ({ id: v.id, name: v.businessName }))}
        pros={pros.map((p) => ({ id: p.id, name: p.displayName }))}
        categories={cats}
        serviceCategories={proCats}
      />

      <h2 className="text-lg font-bold text-navy-900 mt-6 mb-3">All rules ({rules.length})</h2>
      <div className="card-il overflow-x-auto">
        <table className="w-full text-sm min-w-[680px]">
          <thead>
            <tr className="text-left text-xs uppercase tracking-wide text-slate-500 border-b border-slate-200">
              <th className="px-4 py-2.5">Scope</th>
              <th className="px-4 py-2.5">Basis</th>
              <th className="px-4 py-2.5">Target</th>
              <th className="px-4 py-2.5">Rate</th>
              <th className="px-4 py-2.5">Effective</th>
              <th className="px-4 py-2.5">Status</th>
              <th className="px-4 py-2.5"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rules.map((r) => (
              <tr key={r.id}>
                <td className="px-4 py-2.5 font-semibold text-navy-900">{r.scope}</td>
                <td className="px-4 py-2.5">{r.scope === "GLOBAL" ? (r.refId === "SERVICE" ? "SERVICE" : "PRODUCT") : "—"}</td>
                <td className="px-4 py-2.5 text-slate-500">{targetLabel(r.scope, r.refId)}</td>
                <td className="px-4 py-2.5 font-bold text-brand-600">{ratePct(r.rate)}{!r.fixedFee.isZero() ? ` + ${formatMoney(r.fixedFee)}` : ""}</td>
                <td className="px-4 py-2.5 text-xs text-slate-500">{new Date(r.effectiveFrom).toLocaleDateString("en-GB")}</td>
                <td className="px-4 py-2.5"><StatusBadge status={r.active ? "ACTIVE" : "ARCHIVED"} /></td>
                <td className="px-4 py-2.5 text-right"><RuleActions ruleId={r.id} active={r.active} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </DashShell>
  );
}
