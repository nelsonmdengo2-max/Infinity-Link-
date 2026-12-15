import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { redirect } from "next/navigation";
import Link from "next/link";
import { formatMoney, statusLabel } from "@/lib/constants";
import { moneyNum } from "@/lib/money";
import { vendorAvailableBalance, professionalAvailableBalance } from "@/lib/ledger";
import { Stat, StatusBadge, DashNav, DashShell } from "@/components/ui";
import { QuotationActions, BookingActions, WithdrawButton, ReviewButton } from "./actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "My Account" };

export default async function AccountPage() {
  const session = await requireUser();
  if (session.roles.includes("SUPER_ADMIN")) redirect("/admin");
  const userId = session.user.id;

  const [orders, bookings, projectRequests, notifications, vendorProfile, proProfile] = await Promise.all([
    db.order.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, take: 10, include: { vendorOrders: { include: { vendorProfile: { select: { businessName: true } } } } } }),
    db.booking.findMany({ where: { customerId: userId }, orderBy: { createdAt: "desc" }, take: 10, include: { professional: { select: { displayName: true, userId: true } }, service: true } }),
    db.projectRequest.findMany({ where: { customerId: userId }, orderBy: { createdAt: "desc" }, take: 10, include: { quotations: { include: { professionalProfile: { select: { displayName: true, verified: true } } } } } }),
    db.notification.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, take: 6 }),
    db.vendorProfile.findUnique({ where: { userId } }),
    db.professionalProfile.findUnique({ where: { userId } }),
  ]);

  const vendorBalance = vendorProfile ? await vendorAvailableBalance(vendorProfile.id) : null;
  const proBalance = proProfile ? await professionalAvailableBalance(proProfile.id) : null;
  const vendorBalanceNum = vendorBalance != null ? moneyNum(vendorBalance) : null;
  const proBalanceNum = proBalance != null ? moneyNum(proBalance) : null;

  // ProjectRequest stores categoryId as a plain scalar (no relation), so resolve names separately.
  const proCategories = await db.professionalCategory.findMany({
    where: { id: { in: [...new Set(projectRequests.map((pr) => pr.categoryId))] } },
    select: { id: true, name: true },
  });
  const categoryNameById = new Map(proCategories.map((c) => [c.id, c.name]));

  return (
    <DashShell
      nav={<DashNav base="Infinity Link customer dashboard" active="/account" items={[
        { href: "/account", label: "Overview" },
        { href: "/cart", label: "Cart" },
        { href: "/request-quote", label: "New quotation request" },
        { href: "/messages", label: "Messages" },
        ...(vendorProfile ? [{ href: "/vendor", label: "Vendor dashboard" }] : []),
        ...(proProfile ? [{ href: "/pro", label: "Pro dashboard" }] : []),
      ]} />}
      active="/account"
      base="Customer"
      title={`Habari, ${session.user.name.split(" ")[0]} 👋`}
    >
      <section className="mb-6 overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
        <div className="bg-gradient-to-r from-[#0B1F3A] to-[#115E59] px-5 py-5 text-white md:px-7">
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-2xl border-2 border-white/30 bg-white/10 text-2xl font-bold">
              {proProfile?.avatarUrl ? <img src={proProfile.avatarUrl} alt={proProfile.displayName} className="h-full w-full object-cover" /> : session.user.name.slice(0,1).toUpperCase()}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-teal-200">Your Infinity Link account</p>
              <h2 className="mt-1 text-xl font-bold">{session.user.name}</h2>
              <p className="mt-1 text-sm text-white/70">{proProfile ? "Customer · Professional" : vendorProfile ? "Customer · Vendor" : "Customer account"}{proProfile?.status ? ` · Professional status: ${statusLabel(proProfile.status)}` : ""}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              {vendorProfile && <Link href="/vendor" className="rounded-xl border border-white/20 bg-white/10 px-4 py-2 text-sm font-semibold text-white hover:bg-white/20">Vendor workspace</Link>}
              {proProfile && <Link href="/pro" className="rounded-xl border border-white/20 bg-white/10 px-4 py-2 text-sm font-semibold text-white hover:bg-white/20">Professional workspace</Link>}
            </div>
          </div>
        </div>
        <div className="grid gap-3 p-4 sm:grid-cols-3 md:px-7">
          <div className="rounded-xl bg-slate-50 p-3"><p className="text-xs text-slate-500">Account email</p><p className="mt-1 truncate text-sm font-semibold text-slate-800">{session.user.email}</p></div>
          <div className="rounded-xl bg-slate-50 p-3"><p className="text-xs text-slate-500">Account type</p><p className="mt-1 text-sm font-semibold text-slate-800">{proProfile ? "Professional & Customer" : vendorProfile ? "Vendor & Customer" : "Customer"}</p></div>
          <div className="rounded-xl bg-slate-50 p-3"><p className="text-xs text-slate-500">Member since</p><p className="mt-1 text-sm font-semibold text-slate-800">Infinity Link member</p></div>
        </div>
      </section>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
        <Stat label="Orders" value={orders.length} sub="recent 10" />
        <Stat label="Bookings" value={bookings.length} sub="recent 10" />
        <Stat label="Quote requests" value={projectRequests.length} />
        {vendorBalanceNum != null || proBalanceNum != null ? (
          <Stat accent label="My payable balance" value={formatMoney(Math.max(0, (vendorBalanceNum ?? 0) + (proBalanceNum ?? 0)))} sub="withdraw earnings below" />
        ) : (
          <Stat label="Membership" value="FREE" sub="no subscription required" />
        )}
      </div>

      {/* orders */}
      <section className="mb-8">
        <h2 className="text-lg font-bold text-navy-900 mb-3">My Orders</h2>
        {orders.length === 0 ? <div className="card-il p-6 text-sm text-slate-500">No orders yet — browse the marketplace.</div> : (
          <div className="card-il divide-y divide-slate-100">
            {orders.map((o) => (
              <Link key={o.id} href={`/orders/${o.orderNumber}`} className="flex flex-wrap items-center gap-2 px-4 py-3 hover:bg-brand-50">
                <span className="font-semibold text-navy-900 text-sm">{o.orderNumber}</span>
                <span className="text-xs text-slate-500">{o.vendorOrders.map((v) => v.vendorProfile.businessName).join(", ")}</span>
                <span className="ml-auto"><StatusBadge status={o.status} /></span>
                <span className="font-bold text-navy-900 text-sm w-28 text-right">{formatMoney(o.total)}</span>
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* bookings */}
      <section className="mb-8">
        <h2 className="text-lg font-bold text-navy-900 mb-3">My Bookings</h2>
        {bookings.length === 0 ? <div className="card-il p-6 text-sm text-slate-500">No bookings yet.</div> : (
          <div className="space-y-3">
            {bookings.map((b) => (
              <div key={b.id} className="card-il p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-navy-900 text-sm">{b.bookingNumber} — {b.service?.title ?? "Professional service"}</span>
                  <StatusBadge status={b.status} />
                  <span className="ml-auto font-bold text-navy-900">{formatMoney(b.agreedAmount)}</span>
                </div>
                <div className="text-xs text-slate-500 mt-1">Professional: {b.professional.displayName} • {b.scheduledDate ? new Date(b.scheduledDate).toLocaleDateString("en-GB") : "date TBD"} • {statusLabel(b.status)}</div>
                <BookingActions bookingId={b.id} status={b.status} />
              </div>
            ))}
          </div>
        )}
      </section>

      {/* quotations */}
      <section className="mb-8">
        <h2 className="text-lg font-bold text-navy-900 mb-3">My Quotation Requests</h2>
        {projectRequests.length === 0 ? <div className="card-il p-6 text-sm text-slate-500">No requests yet — <Link href="/request-quote" className="text-brand-600 font-semibold">request a quotation</Link>.</div> : (
          <div className="space-y-4">
            {projectRequests.map((pr) => (
              <div key={pr.id} className="card-il p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-navy-900 text-sm">{pr.title}</span>
                  <StatusBadge status={pr.status} />
                  <span className="text-xs text-slate-500">{categoryNameById.get(pr.categoryId)}</span>
                </div>
                <div className="mt-2 space-y-2">
                  {pr.quotations.length === 0 && <div className="text-xs text-slate-500">Awaiting quotations from professionals...</div>}
                  {pr.quotations.map((q) => (
                    <div key={q.id} className="rounded-lg border border-slate-200 p-3 flex flex-wrap items-center gap-2">
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-navy-900 flex items-center gap-1">
                          {q.professionalProfile.displayName} {q.professionalProfile.verified && "✓"}
                        </div>
                        <div className="text-xs text-slate-500">{q.timeline ? `${q.timeline} • ` : ""}{q.message?.slice(0, 90) ?? ""}</div>
                      </div>
                      <span className="text-sm font-bold text-brand-600 ml-auto">{formatMoney(q.amount)}</span>
                      <StatusBadge status={q.status} />
                      {q.status === "SENT" && pr.status !== "CLOSED" && <QuotationActions quotationId={q.id} />}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* withdrawals */}
      {(vendorBalanceNum != null || proBalanceNum != null) && (
        <section className="mb-8">
          <h2 className="text-lg font-bold text-navy-900 mb-3">Earnings & withdrawals</h2>
          <div className="card-il p-4">
            {vendorBalanceNum != null && (
              <div className="flex items-center justify-between py-2 border-b border-slate-100">
                <div><div className="font-semibold text-navy-900 text-sm">Vendor earnings</div><div className="text-xs text-slate-500">from product sales</div></div>
                <div className="flex items-center gap-3"><span className="font-bold text-brand-600">{formatMoney(Math.max(0, vendorBalanceNum))}</span><WithdrawButton userType="VENDOR" available={Math.max(0, vendorBalanceNum)} /></div>
              </div>
            )}
            {proBalanceNum != null && (
              <div className="flex items-center justify-between py-2">
                <div><div className="font-semibold text-navy-900 text-sm">Professional earnings</div><div className="text-xs text-slate-500">from completed services</div></div>
                <div className="flex items-center gap-3"><span className="font-bold text-brand-600">{formatMoney(Math.max(0, proBalanceNum))}</span><WithdrawButton userType="PROFESSIONAL" available={Math.max(0, proBalanceNum)} /></div>
              </div>
            )}
            <p className="text-xs text-slate-400 mt-2">Commission is already deducted. Withdrawals are reviewed by finance before payout.</p>
          </div>
        </section>
      )}

      {/* notifications */}
      <section className="mb-8">
        <h2 className="text-lg font-bold text-navy-900 mb-3">Notifications</h2>
        <div className="card-il divide-y divide-slate-100">
          {notifications.length === 0 && <div className="p-4 text-sm text-slate-500">No notifications.</div>}
          {notifications.map((n) => (
            <Link key={n.id} href={n.link ?? "#"} className="flex items-start gap-3 px-4 py-3 hover:bg-brand-50">
              <span className={`mt-1.5 w-2 h-2 rounded-full shrink-0 ${n.readAt ? "bg-slate-300" : "bg-teal-500"}`} />
              <div className="min-w-0"><div className="text-sm font-semibold text-navy-900">{n.title}</div><div className="text-xs text-slate-500 line-clamp-1">{n.body}</div></div>
              <span className="ml-auto text-xs text-slate-400 whitespace-nowrap">{new Date(n.createdAt).toLocaleDateString("en-GB")}</span>
            </Link>
          ))}
        </div>
      </section>

      <ReviewHelper userId={userId} />
    </DashShell>
  );
}

async function ReviewHelper({ userId }: { userId: string }) {
  // products delivered recently that can be reviewed
  const items = await db.orderItem.findMany({
    where: { vendorOrder: { order: { userId, status: { in: ["COMPLETED"] } } }, productId: { not: null } },
    include: { product: { select: { id: true, title: true, slug: true } }, vendorOrder: { select: { order: { select: { orderNumber: true } } } } },
    take: 5,
    orderBy: { id: "desc" },
  });
  const reviewedIds = new Set(
    (
      await db.review.findMany({
        where: { authorId: userId, targetType: "PRODUCT", targetId: { in: items.map((i) => i.productId).filter((id): id is string => id !== null) } },
        select: { targetId: true },
      })
    ).map((r) => r.targetId),
  );
  const pending = items.filter(
    (i): i is (typeof items)[number] & { productId: string } => i.productId !== null && !reviewedIds.has(i.productId),
  );
  if (pending.length === 0) return null;
  return (
    <section className="mb-8">
      <h2 className="text-lg font-bold text-navy-900 mb-3">Review your purchases</h2>
      <div className="card-il p-4 space-y-2">
        {pending.map((i) => (
          <div key={i.id} className="flex items-center justify-between gap-2 text-sm">
            <span className="text-navy-900">{i.product?.title}</span>
            <ReviewButton targetType="PRODUCT" targetId={i.productId} orderRef={i.vendorOrder.order.orderNumber} label={i.product?.title ?? "Product"} />
          </div>
        ))}
      </div>
    </section>
  );
}
