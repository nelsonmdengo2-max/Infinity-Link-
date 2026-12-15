import { db } from "@/lib/db";
import { requireUserPage } from "@/lib/auth_guard";
import { StatusBadge, DashNav, DashShell } from "@/components/ui";
import { ApprovalButtons } from "./approval-buttons";

export const dynamic = "force-dynamic";
export const metadata = { title: "Admin Approvals" };

export default async function AdminApprovals() {
  await requireUserPage("/admin/approvals");
  const [vendorProfiles, pros, products, shops] = await Promise.all([
    db.vendorProfile.findMany({ where: { status: "PENDING_APPROVAL" }, include: { user: { select: { name: true, email: true } } } }),
    db.professionalProfile.findMany({ where: { status: "PENDING_APPROVAL" }, include: { user: { select: { name: true, email: true } }, services: { include: { category: true } } } }),
    db.product.findMany({ where: { status: "PENDING_REVIEW" }, include: { vendorProfile: { select: { businessName: true } }, category: { select: { name: true } } } }),
    db.shop.findMany({ where: { status: "PENDING_APPROVAL" } }),
  ]);

  return (
    <DashShell
      nav={<DashNav base="Infinity Link administration" active="/admin/approvals" items={[
        { href: "/admin", label: "Overview" },
        { href: "/admin/approvals", label: "Approvals" },
        { href: "/admin/users", label: "Users & vendors" },
        { href: "/admin/commission-rules", label: "Commission rules" },
        { href: "/admin/finance", label: "Finance" },
      ]} />}
      active="/admin/approvals"
      base="Admin"
      title="Approvals & Moderation"
    >
      <section className="mb-8">
        <h2 className="text-lg font-bold text-navy-900 mb-3">Vendor applications ({vendorProfiles.length})</h2>
        {vendorProfiles.length === 0 && <EmptyRow text="No pending vendor applications." />}
        <div className="space-y-3">
          {vendorProfiles.map((v) => (
            <div key={v.id} className="card-il p-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-navy-900">{v.businessName}</span>
                <span className="chip-il bg-brand-50 text-brand-700">{v.category}</span>
                <span className="text-xs text-slate-500">{v.user.name} • {v.user.email}</span>
                <span className="ml-auto flex gap-2"><ApprovalButtons type="vendor" id={v.id} /></span>
              </div>
              {v.description && <p className="text-sm text-slate-600 mt-1.5">{v.description}</p>}
              <div className="text-xs text-slate-500 mt-1">{v.address ?? "—"}</div>
            </div>
          ))}
        </div>
      </section>

      <section className="mb-8">
        <h2 className="text-lg font-bold text-navy-900 mb-3">Professional applications ({pros.length})</h2>
        {pros.length === 0 && <EmptyRow text="No pending professional applications." />}
        <div className="space-y-3">
          {pros.map((p) => (
            <div key={p.id} className="card-il p-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-navy-900">{p.displayName}</span>
                <span className="text-xs text-slate-500">{p.user.name} • {p.user.email}</span>
                <span className="ml-auto flex gap-2"><ApprovalButtons type="professional" id={p.id} /></span>
              </div>
              {p.headline && <p className="text-sm text-slate-600 mt-1.5">{p.headline}</p>}
              <div className="text-xs text-slate-500 mt-1">
                {p.experienceYears} yrs • {[...new Set(p.services.map((s) => s.category.name))].join(", ") || "no categories"}
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="mb-8">
        <h2 className="text-lg font-bold text-navy-900 mb-3">Products awaiting review ({products.length})</h2>
        {products.length === 0 && <EmptyRow text="No products to moderate." />}
        <div className="space-y-3">
          {products.map((p) => (
            <div key={p.id} className="card-il p-4 flex flex-wrap items-center gap-2">
              <span className="font-semibold text-navy-900">{p.title}</span>
              <span className="text-xs text-slate-500">{p.vendorProfile.businessName} • {p.category.name}</span>
              <span className="ml-auto flex gap-2"><ApprovalButtons type="product" id={p.id} /></span>
            </div>
          ))}
        </div>
      </section>

      <section className="mb-8">
        <h2 className="text-lg font-bold text-navy-900 mb-3">Shops pending ({shops.length})</h2>
        {shops.length === 0 && <EmptyRow text="No pending shops." />}
        <div className="space-y-3">
          {shops.map((s) => (
            <div key={s.id} className="card-il p-4 flex flex-wrap items-center gap-2">
              <span className="font-semibold text-navy-900">{s.name}</span>
              <StatusBadge status={s.status} />
              <span className="ml-auto flex gap-2"><ApprovalButtons type="shop" id={s.id} /></span>
            </div>
          ))}
        </div>
      </section>
    </DashShell>
  );
}

function EmptyRow({ text }: { text: string }) {
  return <div className="card-il p-4 text-sm text-slate-500">{text}</div>;
}
