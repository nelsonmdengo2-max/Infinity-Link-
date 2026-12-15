import { db } from "@/lib/db";
import { redirect } from "next/navigation";
import { requireUserPage } from "@/lib/auth_guard";
import { formatMoney } from "@/lib/constants";
import { StatusBadge, DashNav, DashShell } from "@/components/ui";
import { AddServiceForm, ServiceRowActions } from "./service-form";

export const dynamic = "force-dynamic";
export const metadata = { title: "My Services" };

export default async function ProServices() {
  const session = await requireUserPage("/pro/services");
  const pro = await db.professionalProfile.findUnique({ where: { userId: session.user.id } });
  if (!pro) redirect("/onboarding?type=professional");

  const [services, cats] = await Promise.all([
    db.professionalService.findMany({ where: { professionalProfileId: pro.id }, orderBy: { createdAt: "desc" }, include: { category: true } }),
    db.professionalCategory.findMany({ orderBy: { group: "asc" } }),
  ]);

  return (
    <DashShell
      nav={<DashNav base={`${pro.displayName} — professional`} active="/pro/services" items={[
        { href: "/pro", label: "Overview" },
        { href: "/pro/services", label: "My services" },
        { href: "/pro/jobs", label: "Jobs & bookings" },
        { href: "/pro/quotations", label: "Quotation requests" },
        { href: "/account", label: "Earnings & withdrawals" },
        { href: "/messages", label: "Messages" },
      ]} />}
      active="/pro/services"
      base="Professional"
      title="My Services"
    >
      {pro.status !== "APPROVED" ? (
        <div className="card-il p-6 bg-amber-50 border-amber-200 text-sm text-slate-600">Your profile must be approved before publishing services.</div>
      ) : (
        <AddServiceForm categories={cats.map((c) => ({ id: c.id, name: `${c.name} (${c.group.replaceAll("_", " ").toLowerCase()})` }))} />
      )}

      <h2 className="text-lg font-bold text-navy-900 mt-8 mb-3">All services ({services.length})</h2>
      <div className="space-y-3">
        {services.length === 0 && <div className="card-il p-6 text-sm text-slate-500">No services yet — publish your first service above.</div>}
        {services.map((s) => (
          <div key={s.id} className="card-il p-4 flex flex-wrap items-center gap-2">
            <div className="min-w-0 flex-1">
              <div className="font-semibold text-navy-900 text-sm">{s.title}</div>
              <div className="text-xs text-slate-500">{s.category.name} • {s.pricingMethod.replaceAll("_", " ").toLowerCase()} • {formatMoney(s.basePrice)}</div>
            </div>
            <StatusBadge status={s.status} />
            <ServiceRowActions serviceId={s.id} status={s.status} />
          </div>
        ))}
      </div>
    </DashShell>
  );
}
