import Link from 'next/link';
import { notFound } from 'next/navigation';
import { CheckCircle2, Package, Truck } from 'lucide-react';
import { db } from '@/lib/prisma';
import { getSession } from '@/lib/auth';
import { formatTZS } from '@/lib/money';
import { confirmDeliveryAction } from '@/lib/actions/orders';
import { StatusBadge } from '@/components/status-badge';
import { StatusTimeline, DetailRow, StatCard } from '@/components/dashboard/dash-shell';
import { SubmitButton } from '@/components/submit-button';
import { LinkButton } from '@/components/ui/button';
import { Badge } from '@/components/ui/form';
import { formatDate } from '@/lib/utils';

export const metadata = { title: 'Order Details' };

export default async function DashboardOrderDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ id }, sp, session] = await Promise.all([params, searchParams, getSession()]);
  if (!session) return null;

  const order = await db.order.findUnique({
    where: { id },
    include: {
      vendorOrders: {
        include: {
          vendorProfile: { include: { shop: true, user: { select: { id: true, name: true } } } },
          items: true,
          delivery: { include: { events: { orderBy: { createdAt: 'asc' } } } },
        },
        orderBy: { createdAt: 'asc' },
      },
      statusHistory: { orderBy: { createdAt: 'desc' } },
      paymentIntents: { orderBy: { createdAt: 'desc' } },
    },
  });
  if (!order || order.userId !== session.user.id) notFound();

  const latestIntent = order.paymentIntents[0];
  const delivered = sp.delivered === '1';
  const stateError = typeof sp.error === 'string' ? sp.error : '';

  return (
    <div className="space-y-6">
      <nav className="text-xs text-slate-500" aria-label="Breadcrumb">
        <Link href="/dashboard/orders" className="hover:text-brand">
          My Orders
        </Link>
        <span className="mx-2">/</span>
        <span className="text-slate-700">{order.orderNumber}</span>
      </nav>

      {delivered && (
        <p className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-700" role="status">
          <CheckCircle2 className="h-4 w-4" aria-hidden="true" /> Thank you, delivery confirmed.
        </p>
      )}
      {stateError && (
        <p className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700" role="alert">
          That action is not available for the current status.
        </p>
      )}

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Order total" value={formatTZS(order.total)} tone="navy" hint={`${order.vendorOrders.length} vendor sub-orders`} />
        <StatCard label="Order status" value={order.status.replaceAll('_', ' ')} hint={`Payment: ${order.paymentStatus.replaceAll('_', ' ')}`} />
        <StatCard label="Placed on" value={formatDate(order.createdAt)} hint={order.couponCode ? `Coupon ${order.couponCode}` : 'No coupon'} />
      </div>

      {order.paymentStatus === 'UNPAID' && latestIntent && latestIntent.status !== 'CONFIRMED' && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4">
          <p className="text-sm font-medium text-amber-800">
            This order awaits payment. Reference {latestIntent.reference} ({formatTZS(latestIntent.amount)}).
          </p>
          <LinkButton href={`/checkout/pay/${latestIntent.reference}`} variant="accent" size="sm">
            Pay now
          </LinkButton>
        </div>
      )}

      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="text-base font-bold text-navy">Delivery details</h2>
        <dl className="mt-3">
          <DetailRow label="Recipient">{order.recipientName}</DetailRow>
          <DetailRow label="Phone">{order.phone}</DetailRow>
          <DetailRow label="Address">{[order.street, order.city, order.region].filter(Boolean).join(', ')}</DetailRow>
        </dl>
      </div>

      {/* Vendor sub-orders */}
      <section className="space-y-4">
        <h2 className="text-base font-bold text-navy">Vendor sub-orders</h2>
        {order.vendorOrders.map((vo) => (
          <article key={vo.id} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <header className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-sm font-bold text-navy">{vo.vendorProfile.shop?.name ?? vo.vendorProfile.businessName}</p>
                <p className="text-xs text-slate-500">{vo.subOrderNumber}</p>
              </div>
              <div className="flex items-center gap-2">
                <StatusBadge status={vo.status} />
                <Badge tone="slate">{vo.deliveryMethod === 'VENDOR_MANAGED' ? 'Vendor delivery' : 'Platform delivery'}</Badge>
              </div>
            </header>

            <ul className="mt-4 divide-y divide-slate-100 text-sm">
              {vo.items.map((item) => (
                <li key={item.id} className="flex justify-between gap-3 py-2">
                  <span className="min-w-0 text-slate-700">
                    {item.title} <span className="text-slate-400">x{item.quantity}</span>
                  </span>
                  <span className="shrink-0 font-medium text-slate-900">{formatTZS(item.total)}</span>
                </li>
              ))}
            </ul>
            <dl className="mt-3 space-y-1 border-t border-slate-100 pt-3 text-xs text-slate-500">
              <p className="flex justify-between">
                <span>Subtotal</span>
                <span>{formatTZS(vo.subtotal)}</span>
              </p>
              <p className="flex justify-between">
                <span>Delivery fee</span>
                <span>{formatTZS(vo.deliveryFee)}</span>
              </p>
            </dl>

            {vo.delivery && vo.delivery.events.length > 0 && (
              <div className="mt-4 rounded-lg bg-slate-50 p-3">
                <p className="flex items-center gap-1.5 text-xs font-bold text-navy">
                  <Truck className="h-3.5 w-3.5 text-accent" aria-hidden="true" /> Delivery tracking
                </p>
                <ul className="mt-2 space-y-1 text-xs text-slate-600">
                  {vo.delivery.events.map((event) => (
                    <li key={event.id} className="flex justify-between gap-2">
                      <span>
                        {event.status.replaceAll('_', ' ')}
                        {event.note ? ` - ${event.note}` : ''}
                      </span>
                      <span className="text-slate-400">{formatDate(event.createdAt)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {vo.status === 'SHIPPED' && (
              <form action={confirmDeliveryAction} className="mt-4">
                <input type="hidden" name="vendorOrderId" value={vo.id} />
                <SubmitButton variant="accent" pendingLabel="Confirming...">
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" /> Confirm Delivery
                </SubmitButton>
              </form>
            )}
            {vo.status === 'DELIVERED' && (
              <p className="mt-4 flex items-center gap-1.5 text-sm font-semibold text-emerald-600">
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" /> Delivered and confirmed
              </p>
            )}
            {vo.status === 'PENDING' && order.paymentStatus === 'PAID' && (
              <p className="mt-4 flex items-center gap-1.5 text-sm text-slate-500">
                <Package className="h-4 w-4" aria-hidden="true" /> Waiting for {vo.vendorProfile.shop?.name ?? 'the vendor'} to start processing.
              </p>
            )}
          </article>
        ))}
      </section>

      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="text-base font-bold text-navy">Status history</h2>
        <div className="mt-4">
          <StatusTimeline entries={order.statusHistory.map((h) => ({ status: h.status, note: h.note, createdAt: h.createdAt }))} />
        </div>
      </div>
    </div>
  );
}
