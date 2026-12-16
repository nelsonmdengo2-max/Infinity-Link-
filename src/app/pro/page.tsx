import { db } from "@/lib/db";
import { redirect } from "next/navigation";
import { requireUserPage } from "@/lib/auth_guard";
import { formatMoney, statusLabel } from "@/lib/constants";
import { Stat, DashNav, DashShell } from "@/components/ui";
import { AvatarUploader } from "@/components/avatar-uploader";
import { professionalAvailableBalance } from "@/lib/ledger";
import { moneyNum } from "@/lib/money";
import { Prisma } from "@prisma/client";
import Link from "next/link";

export const dynamic = "force-dynamic";
export const metadata = { title: "Pro Dashboard" };

export default async function ProOverview() {
  const session = await requireUserPage("/pro");
  const pro = await db.professionalProfile.findUnique({ where: { userId: session.user.id } });
  if (!pro) redirect("/onboarding?type=professional");

  const [jobs, quotes, balance, completedJobs] = await Promise.all([
    db.booking.findMany({ where: { professionalProfileId: pro.id }, orderBy: { createdAt: "desc" }, take: 8, include: { service: { select: { title: true } }, project: { select: { title: true } } } }),
    db.quotation.findMany({ where: { professionalProfileId: pro.id }, orderBy: { createdAt: "desc" }, take: 6, include: { projectRequest: { select: { title: true } } } }),
    professionalAvailableBalance(pro.id),
    db.booking.count({ where: { professionalProfileId: pro.id, status: { in: ["COMPLETED", "CUSTOMER_CONFIRMED"] } } }),
  ]);

  const confirmed = jobs.filter((j) => !["PENDING", "PAYMENT_PENDING", "CANCELLED"].includes(j.status));
  const revenue = confirmed.reduce((s, j) => s.plus(j.professionalEarning ?? 0), new Prisma.Decimal(0));
  const newJobs = jobs.filter((j) => j.status === "PENDING").length;

  return (
    <DashShell
      nav={<DashNav base={`${pro.displayName} — professional`} active="/pro" items={[
        { href: "/pro", label: "Overview" },
        { href: "/pro/services", label: "My services" },
        { href: "/pro/jobs", label: "Jobs & bookings", badge: newJobs || undefined },
        { href: "/pro/quotations", label: "Quotation requests" },
        { href: "/account", label: "Earnings & withdrawals" },
        { href: "/messages", label: "Messages" },
      ]} />}
      active="/pro"
      base="Professional"
      title="Professional Overview"
    >
      <section className="card-il p-4 mb-4" aria-label="Profile photo">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="text-sm font-bold uppercase tracking-wide text-slate-500">Profile photo</h2>
          {pro.verified && <span className="chip-il bg-teal-100 text-teal-600">✓ Verified</span>}
        </div>
        <AvatarUploader avatarUrl={pro.avatarUrl} displayName={pro.displayName} />
      </section>
      {pro.status !== "APPROVED" ? (
        <div className="card-il p-6 bg-amber-50 border-amber-200">
          <div className="font-bold text-navy-900">Application status: {statusLabel(pro.status)}</div>
          <p className="text-sm text-slate-600 mt-1">Your profile is under review. Once approved you can publish services, quote on projects and receive bookings. Registration was free.</p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <Stat label="Completed jobs" value={completedJobs} sub={`${Number(pro.rating).toFixed(1)} / 5 rating`} />
            <Stat accent label="Available balance" value={formatMoney(Math.max(0, moneyNum(balance)))} sub="commission already deducted" />
            <Stat label="Net service earnings" value={formatMoney(revenue)} sub="after 15% platform commission" />
            <Stat label="New requests" value={newJobs} sub="bookings to confirm" />
          </div>
          <div className="flex gap-2 mt-4 mb-6">
            <Link href="/pro/services" className="btn-il btn-primary">Publish a service</Link>
            <Link href="/pro/quotations" className="btn-il btn-outline">Find quotation requests</Link>
          </div>

          <h2 className="text-lg font-bold text-navy-900 mb-3">Recent jobs</h2>
          <div className="card-il divide-y divide-slate-100">
            {jobs.length === 0 && <div className="p-4 text-sm text-slate-500">No bookings yet.</div>}
            {jobs.map((j) => (
              <div key={j.id} className="flex flex-wrap items-center gap-2 px-4 py-3 text-sm">
                <span className="font-semibold text-navy-900">{j.bookingNumber}</span>
                <span className="text-slate-600 truncate max-w-[180px]">{j.service?.title ?? j.project?.title ?? ""}</span>
                <span className="text-xs text-slate-500">{j.mode === "QUOTATION_AWARD" ? "via quotation" : "direct"}</span>
                <span className="ml-auto text-xs font-semibold text-navy-900">{formatMoney(j.agreedAmount)}</span>
                <span className="text-xs text-teal-600 w-28 text-right">net {formatMoney(j.professionalEarning ?? 0)}</span>
                <span className="text-xs text-slate-500 w-full md:w-auto">{statusLabel(j.status)}</span>
              </div>
            ))}
          </div>

          <h2 className="text-lg font-bold text-navy-900 mt-6 mb-3">My recent quotations</h2>
          <div className="card-il divide-y divide-slate-100">
            {quotes.length === 0 && <div className="p-4 text-sm text-slate-500">No quotations submitted yet.</div>}
            {quotes.map((q) => (
              <div key={q.id} className="flex items-center gap-2 px-4 py-3 text-sm">
                <span className="text-slate-600 truncate">{q.projectRequest.title}</span>
                <span className="ml-auto font-bold text-navy-900">{formatMoney(q.amount)}</span>
                <span className="text-xs text-slate-500 w-20 text-right">{statusLabel(q.status)}</span>
              </div>
            ))}
          </div>
        </>
      )}
    </DashShell>
  );
}
