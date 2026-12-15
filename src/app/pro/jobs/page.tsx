import { db } from "@/lib/db";
import { redirect } from "next/navigation";
import { requireUserPage } from "@/lib/auth_guard";
import { formatMoney, statusLabel } from "@/lib/constants";
import { StatusBadge, DashNav, DashShell } from "@/components/ui";
import { ProBookingActions } from "./job-actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Jobs & Bookings" };

export default async function ProJobs() {
  const session = await requireUserPage("/pro/jobs");
  const pro = await db.professionalProfile.findUnique({ where: { userId: session.user.id } });
  if (!pro) redirect("/onboarding?type=professional");

  const jobs = await db.booking.findMany({
    where: { professionalProfileId: pro.id },
    orderBy: { createdAt: "desc" },
    include: { customer: { select: { name: true, phone: true } }, service: { select: { title: true } }, project: { select: { title: true } }, jobUpdates: { orderBy: { createdAt: "desc" }, take: 2 } },
  });

  return (
    <DashShell
      nav={<DashNav base={`${pro.displayName} — professional`} active="/pro/jobs" items={[
        { href: "/pro", label: "Overview" },
        { href: "/pro/services", label: "My services" },
        { href: "/pro/jobs", label: "Jobs & bookings" },
        { href: "/pro/quotations", label: "Quotation requests" },
        { href: "/account", label: "Earnings & withdrawals" },
        { href: "/messages", label: "Messages" },
      ]} />}
      active="/pro/jobs"
      base="Professional"
      title="Jobs & Bookings"
    >
      <p className="text-sm text-slate-500 mb-3">Booking lifecycle: request → confirm → customer pays (commission 15% recorded) → start work → mark complete → customer confirms → earnings released.</p>
      {jobs.length === 0 ? (
        <div className="card-il p-6 text-sm text-slate-500">No bookings yet. Publish services and respond to quotation requests to receive jobs.</div>
      ) : (
        <div className="space-y-4">
          {jobs.map((j) => (
            <div key={j.id} className="card-il overflow-hidden">
              <div className="px-4 py-2.5 bg-brand-50 border-b border-brand-100 flex flex-wrap items-center gap-2">
                <span className="font-semibold text-navy-900 text-sm">{j.bookingNumber}</span>
                <span className="text-slate-600 text-sm truncate max-w-[220px]">{j.service?.title ?? j.project?.title ?? ""}</span>
                <StatusBadge status={j.status} />
                <span className="ml-auto font-bold text-navy-900">{formatMoney(j.agreedAmount)}</span>
                <span className="text-xs text-teal-600">commission {formatMoney(j.commissionAmount ?? 0)} • net {formatMoney(j.professionalEarning ?? 0)}</span>
              </div>
              <div className="px-4 py-3 text-sm text-slate-600 grid md:grid-cols-2 gap-2">
                <div>
                  <div>Customer: <strong>{j.customer.name}</strong></div>
                  {j.customer.phone && <div>📞 {j.customer.phone}</div>}
                  {j.scheduledDate && <div>📅 {new Date(j.scheduledDate).toLocaleString("en-GB")}</div>}
                  {j.notes && <div className="mt-1 text-xs bg-slate-50 rounded p-2">{j.notes}</div>}
                </div>
                <div className="text-xs text-slate-500">
                  {j.jobUpdates.map((u) => (
                    <div key={u.id}>{new Date(u.createdAt).toLocaleString("en-GB")} — {u.note ?? statusLabel(u.status)}</div>
                  ))}
                </div>
              </div>
              <div className="px-4 py-3 border-t border-slate-100">
                <ProBookingActions bookingId={j.id} status={j.status} />
              </div>
            </div>
          ))}
        </div>
      )}
    </DashShell>
  );
}
