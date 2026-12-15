import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { db } from '@/lib/prisma';
import { getSession } from '@/lib/auth';
import { formatTZS } from '@/lib/money';
import { StatusBadge } from '@/components/status-badge';
import { EmptyState } from '@/components/empty-state';
import { LinkButton } from '@/components/ui/button';
import { StatCard } from '@/components/dashboard/dash-shell';
import { formatDate } from '@/lib/utils';

export const metadata = { title: 'Dashboard' };

export default async function DashboardOverviewPage() {
  const session = await getSession();
  if (!session) return null;
  const userId = session.user.id;

  const [orderCount, paidSpend, bookingCount, unread, recentOrders, recentBookings] = await Promise.all([
    db.order.count({ where: { userId } }),
    db.order.aggregate({ _sum: { total: true }, where: { userId, paymentStatus: 'PAID' } }),
    db.booking.count({ where: { customerId: userId } }),
    db.notification.count({ where: { userId, readAt: null } }),
    db.order.findMany({ where: { userId }, orderBy: { createdAt: 'desc' }, take: 5 }),
    db.booking.findMany({
      where: { customerId: userId },
      orderBy: { createdAt: 'desc' },
      take: 4,
      include: { professional: true, service: true },
    }),
  ]);

  return (
    <div className="space-y-8">
      <section className="rounded-xl bg-navy p-6 text-white">
        <p className="text-xs uppercase tracking-wider text-slate-300">Welcome back</p>
        <h2 className="mt-1 text-xl font-bold">{session.user.name}</h2>
        <p className="mt-2 max-w-xl text-sm text-slate-300">
          Track your orders, bookings and quotations here. Delivery fees and commissions are always shown up front.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <LinkButton href="/products" variant="accent" size="sm">
            Shop products
          </LinkButton>
          <LinkButton href="/professionals" size="sm" className="border border-white/30 bg-white/10 text-white hover:bg-white/20 hover:text-white">
            Hire a professional
          </LinkButton>
        </div>
      </section>

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Orders" value={orderCount} hint="All time" />
        <StatCard label="Total spent" value={formatTZS(paidSpend._sum.total ?? 0)} hint="Paid orders" tone="accent" />
        <StatCard label="Bookings" value={bookingCount} hint="Service jobs" />
        <StatCard label="Unread alerts" value={unread} hint="Notifications" tone={unread > 0 ? 'green' : 'default'} />
      </section>

      <section>
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-navy">Recent orders</h2>
          <Link href="/dashboard/orders" className="flex items-center gap-1 text-sm font-semibold text-brand hover:underline">
            All orders <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>
        {recentOrders.length === 0 ? (
          <div className="mt-4">
            <EmptyState
              title="No orders yet"
              description="Products you order will appear here with live status tracking."
              action={
                <LinkButton href="/products" variant="accent" size="sm">
                  Browse products
                </LinkButton>
              }
            />
          </div>
        ) : (
          <ul className="mt-4 space-y-3">
            {recentOrders.map((order) => (
              <li key={order.id}>
                <Link
                  href={`/dashboard/orders/${order.id}`}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm hover:border-brand/50"
                >
                  <div>
                    <p className="text-sm font-bold text-navy">{order.orderNumber}</p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {formatDate(order.createdAt)}
                      {order.couponCode ? ` - coupon ${order.couponCode}` : ' - no coupon'}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <StatusBadge status={order.status} />
                    <StatusBadge status={order.paymentStatus} />
                    <p className="text-sm font-bold text-navy">{formatTZS(order.total)}</p>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-navy">Recent bookings</h2>
          <Link href="/dashboard/bookings" className="flex items-center gap-1 text-sm font-semibold text-brand hover:underline">
            All bookings <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>
        {recentBookings.length === 0 ? (
          <div className="mt-4">
            <EmptyState
              title="No bookings yet"
              description="Book a verified professional for installation and construction work."
              action={
                <LinkButton href="/professionals" variant="accent" size="sm">
                  Find a professional
                </LinkButton>
              }
            />
          </div>
        ) : (
          <ul className="mt-4 space-y-3">
            {recentBookings.map((booking) => (
              <li key={booking.id}>
                <Link
                  href={`/dashboard/bookings/${booking.id}`}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm hover:border-brand/50"
                >
                  <div>
                    <p className="text-sm font-bold text-navy">{booking.service?.title ?? 'Professional service'}</p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {booking.bookingNumber} - {booking.professional.displayName} - {formatDate(booking.createdAt)}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <StatusBadge status={booking.status} />
                    <p className="text-sm font-bold text-navy">{formatTZS(booking.agreedAmount)}</p>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
