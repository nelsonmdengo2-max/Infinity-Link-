import { db } from "@/lib/db";
import { redirect } from "next/navigation";
import { requireUserPage } from "@/lib/auth_guard";
import { formatMoney } from "@/lib/constants";
import { StatusBadge, DashNav, DashShell } from "@/components/ui";
import { QuoteForm } from "./quote-form";

export const dynamic = "force-dynamic";
export const metadata = { title: "Quotation Requests" };

export default async function ProQuotations() {
  const session = await requireUserPage("/pro/quotations");
  const pro = await db.professionalProfile.findUnique({ where: { userId: session.user.id } });
  if (!pro) redirect("/onboarding?type=professional");

  const [requests, cats] = await Promise.all([
    db.projectRequest.findMany({
      where: { status: { in: ["OPEN", "QUOTATIONS_RECEIVED"] } },
      orderBy: { createdAt: "desc" },
      take: 30,
      include: { quotations: { where: { professionalProfileId: pro.id } } },
    }),
    db.professionalCategory.findMany(),
  ]);
  const catNames = new Map(cats.map((c) => [c.id, c.name]));

  return (
    <DashShell
      nav={<DashNav base={`${pro.displayName} — professional`} active="/pro/quotations" items={[
        { href: "/pro", label: "Overview" },
        { href: "/pro/services", label: "My services" },
        { href: "/pro/jobs", label: "Jobs & bookings" },
        { href: "/pro/quotations", label: "Quotation requests" },
        { href: "/account", label: "Earnings & withdrawals" },
        { href: "/messages", label: "Messages" },
      ]} />}
      active="/pro/quotations"
      base="Professional"
      title="Open Quotation Requests"
    >
      <p className="text-sm text-slate-500 mb-3">No commission is charged for submitting quotations. You are paid when the customer accepts your quotation and completes payment.</p>
      {requests.length === 0 ? (
        <div className="card-il p-6 text-sm text-slate-500">No open requests right now.</div>
      ) : (
        <div className="space-y-4">
          {requests.map((pr) => {
            const myQuote = pr.quotations[0];
            return (
              <div key={pr.id} className="card-il p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-navy-900 text-sm">{pr.title}</span>
                  <StatusBadge status={pr.status} />
                  <span className="chip-il bg-brand-50 text-brand-700">{(pr.categoryId && catNames.get(pr.categoryId)) ?? "General"}</span>
                  <span className="text-xs text-slate-500 ml-auto">{pr.region ?? ""} • {new Date(pr.createdAt).toLocaleDateString("en-GB")}</span>
                </div>
                <p className="text-sm text-slate-600 mt-2">{pr.description}</p>
                <div className="text-xs text-slate-500 mt-1 flex flex-wrap gap-x-4">
                  {pr.dimensions != null && <span>📐 {typeof pr.dimensions === "string" ? pr.dimensions : JSON.stringify(pr.dimensions)}</span>}
                  {pr.imageUrls.length > 0 && <span>📷 photos attached</span>}
                </div>
                <div className="mt-3">
                  {myQuote ? (
                    <div className="rounded-lg border border-teal-200 bg-teal-50 p-3 text-sm flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-navy-900">Your quotation: {formatMoney(myQuote.amount)}</span>
                      <StatusBadge status={myQuote.status} />
                      <span className="text-xs text-slate-500">{myQuote.timeline ?? ""}</span>
                    </div>
                  ) : (
                    <QuoteForm projectRequestId={pr.id} />
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </DashShell>
  );
}
