import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { CreditCard, Lock, ShieldCheck, XCircle } from 'lucide-react';
import { db } from '@/lib/prisma';
import { getSession } from '@/lib/auth';
import { formatTZS } from '@/lib/money';
import { paySuccessAction, payFailAction } from '@/lib/actions/checkout';
import { SubmitButton } from '@/components/submit-button';
import { StatusBadge } from '@/components/status-badge';
import { LinkButton } from '@/components/ui/button';
import { PageSkeleton } from '@/components/page-skeleton';

export const metadata = { title: 'Complete Payment' };

export default async function PayPage({
  params,
  searchParams,
}: {
  params: Promise<{ reference: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ reference }, sp, session] = await Promise.all([params, searchParams, getSession()]);

  if (!session) {
    redirect(`/login?next=${encodeURIComponent(`/checkout/pay/${reference}`)}`);
  }

  const intent = await db.paymentIntent.findUnique({
    where: { reference },
    include: {
      order: {
        include: {
          vendorOrders: { include: { vendorProfile: { include: { shop: true } } } },
        },
      },
      booking: { include: { professional: true, service: true } },
    },
  });
  if (!intent) notFound();

  const failed = sp.failed === '1' || intent.status === 'FAILED';

  if (intent.status === 'CONFIRMED') {
    const dest = intent.orderId ? `/dashboard/orders/${intent.orderId}` : intent.bookingId ? `/dashboard/bookings/${intent.bookingId}` : '/dashboard';
    return (
      <div className="mx-auto max-w-lg px-4 py-16">
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-8 text-center">
          <ShieldCheck className="mx-auto h-12 w-12 text-emerald-600" aria-hidden="true" />
          <h1 className="mt-4 text-xl font-bold text-navy">Payment already confirmed</h1>
          <p className="mt-2 text-sm text-slate-600">
            Payment {intent.reference} for {formatTZS(intent.amount)} was completed successfully.
          </p>
          <LinkButton href={dest} variant="accent" className="mt-6">
            Go to your dashboard
          </LinkButton>
        </div>
      </div>
    );
  }

  const order = intent.order;
  const booking = intent.booking;

  return (
    <div className="mx-auto max-w-lg px-4 py-10 lg:py-16">
      {/* Mock payment terminal */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-lg">
        <div className="bg-navy px-6 py-5 text-white">
          <div className="flex items-center justify-between">
            <p className="flex items-center gap-2 text-sm font-bold tracking-widest">
              <CreditCard className="h-5 w-5 text-accent" aria-hidden="true" /> INFINITY PAY
            </p>
            <span className="rounded-full border border-white/20 bg-white/10 px-2.5 py-0.5 text-[10px] font-semibold text-teal-200">
              SANDBOX TERMINAL
            </span>
          </div>
          <p className="mt-4 text-xs uppercase tracking-wider text-slate-400">Amount due</p>
          <p className="text-3xl font-bold">{formatTZS(intent.amount)}</p>
          <p className="mt-1 font-mono text-xs text-slate-400">Ref: {intent.reference}</p>
        </div>

        <div className="px-6 py-5">
          {failed && (
            <p className="mb-4 flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-sm font-medium text-rose-700" role="alert">
              <XCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              Payment failed. Your order or booking is saved — you can retry below or cancel.
            </p>
          )}
          {intent.status === 'EXPIRED' && (
            <p className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-sm font-medium text-amber-800">
              This payment request expired. Retry to generate a new attempt.
            </p>
          )}

          {/* Summary */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm">
            {order && (
              <>
                <div className="flex items-center justify-between">
                  <p className="font-bold text-navy">Order {order.orderNumber}</p>
                  <StatusBadge status={order.status} />
                </div>
                <ul className="mt-3 space-y-1.5 text-slate-600">
                  {order.vendorOrders.map((vo) => (
                    <li key={vo.id} className="flex justify-between gap-3">
                      <span className="min-w-0 truncate">{vo.vendorProfile.shop?.name ?? vo.vendorProfile.businessName}</span>
                      <span className="shrink-0 font-medium text-slate-800">{formatTZS(vo.subtotal)}</span>
                    </li>
                  ))}
                </ul>
                <div className="mt-3 space-y-1 border-t border-slate-200 pt-2 text-xs text-slate-500">
                  <p className="flex justify-between">
                    <span>Delivery</span>
                    <span>{formatTZS(order.deliveryFee)}</span>
                  </p>
                  {Number(order.discount) > 0 && (
                    <p className="flex justify-between text-emerald-700">
                      <span>Discount {order.couponCode ?? ''}</span>
                      <span>- {formatTZS(order.discount)}</span>
                    </p>
                  )}
                  <p className="flex justify-between font-bold text-navy">
                    <span>Total</span>
                    <span>{formatTZS(order.total)}</span>
                  </p>
                </div>
                <p className="mt-3 text-xs text-slate-500">
                  Deliver to: {order.recipientName}, {[order.street, order.city, order.region].filter(Boolean).join(', ')}
                </p>
              </>
            )}
            {booking && (
              <>
                <div className="flex items-center justify-between">
                  <p className="font-bold text-navy">Booking {booking.bookingNumber}</p>
                  <StatusBadge status={booking.status} />
                </div>
                <ul className="mt-3 space-y-1.5 text-slate-600">
                  <li className="flex justify-between gap-3">
                    <span className="min-w-0 truncate">{booking.service?.title ?? 'Professional service'}</span>
                    <span className="shrink-0 font-medium text-slate-800">{formatTZS(booking.agreedAmount)}</span>
                  </li>
                  <li className="flex justify-between gap-3">
                    <span>Professional</span>
                    <span className="shrink-0 font-medium text-slate-800">{booking.professional.displayName}</span>
                  </li>
                </ul>
                {booking.scheduledDate && (
                  <p className="mt-3 text-xs text-slate-500">Scheduled for {new Date(booking.scheduledDate).toDateString()}</p>
                )}
              </>
            )}
          </div>

          <div className="mt-5 space-y-2.5">
            <form action={paySuccessAction}>
              <input type="hidden" name="reference" value={intent.reference} />
              <SubmitButton variant="accent" size="lg" className="w-full" pendingLabel="Confirming payment...">
                Simulate Successful Payment
              </SubmitButton>
            </form>
            <form action={payFailAction}>
              <input type="hidden" name="reference" value={intent.reference} />
              <SubmitButton variant="outline" className="w-full !border-rose-300 !text-rose-600 hover:!border-rose-500" pendingLabel="Failing payment...">
                Simulate Failed Payment
              </SubmitButton>
            </form>
            <Link
              href={intent.orderId ? `/dashboard/orders/${intent.orderId}` : booking ? `/dashboard/bookings/${booking.id}` : '/dashboard'}
              className="block rounded-lg py-2.5 text-center text-sm font-semibold text-slate-500 hover:text-slate-700"
            >
              Cancel and pay later
            </Link>
          </div>

          <p className="mt-5 flex items-start gap-2 rounded-lg bg-slate-50 p-3 text-xs leading-5 text-slate-500">
            <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent" aria-hidden="true" />
            This is a mock payment gateway for demonstration. No real money moves. A real provider (M-Pesa, Tigo Pesa,
            card) plugs into the same PaymentIntent and webhook flow.
          </p>
        </div>
      </div>
    </div>
  );
}

export function Loading() {
  return (
    <div className="mx-auto max-w-lg px-4 py-16">
      <PageSkeleton />
    </div>
  );
}
