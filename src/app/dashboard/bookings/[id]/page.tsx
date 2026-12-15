import Link from 'next/link';
import { notFound } from 'next/navigation';
import { db } from '@/lib/prisma';
import { getSession } from '@/lib/auth';
import { formatTZS } from '@/lib/money';
import { StatusBadge } from '@/components/status-badge';
import { BookingActions } from '@/app/account/actions';
import { formatDateTime, formatDate } from '@/lib/utils';

export const metadata = { title: 'Booking details' };

export default async function BookingDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return null;
  const { id } = await params;

  const booking = await db.booking.findUnique({
    where: { id },
    include: {
      professional: { select: { displayName: true, slug: true, verified: true } },
      service: { select: { title: true, basePrice: true, pricingMethod: true } },
      project: { select: { title: true, city: true, region: true } },
      paymentIntents: { orderBy: { createdAt: 'desc' }, take: 1 },
      jobUpdates: { orderBy: { createdAt: 'asc' } },
    },
  });

  if (!booking || booking.customerId !== session.user.id) notFound();

  const latestIntent = booking.paymentIntents[0];
  const needsPayment = ['PAYMENT_PENDING', 'ACCEPTED', 'QUOTATION_SENT'].includes(booking.status);

  return (
    <div className="space-y-6">
      {/* summary */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-lg font-bold text-navy">{booking.bookingNumber}</p>
            <p className="mt-0.5 text-sm text-slate-500">
              {booking.service?.title ?? booking.project?.title ?? 'Professional service'}
              {' • '}
              <Link href={`/professionals/${booking.professional.slug}`} className="font-semibold text-brand hover:underline">
                {booking.professional.displayName}
              </Link>
              {booking.professional.verified && ' ✓'}
            </p>
          </div>
          <div className="text-right">
            <StatusBadge status={booking.status} />
            <p className="mt-2 text-xl font-extrabold text-navy">{formatTZS(booking.agreedAmount)}</p>
            <p className="text-xs text-slate-500">agreed amount (incl. platform commission)</p>
          </div>
        </div>

        <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-3">
          <div>
            <dt className="text-slate-500">Preferred date</dt>
            <dd className="font-semibold text-navy">{booking.scheduledDate ? formatDate(booking.scheduledDate) : 'To be agreed'}</dd>
          </div>
          <div>
            <dt className="text-slate-500">Mode</dt>
            <dd className="font-semibold text-navy">{booking.mode === 'QUOTATION_AWARD' ? 'Via quotation' : 'Direct booking'}</dd>
          </div>
          <div>
            <dt className="text-slate-500">Location</dt>
            <dd className="font-semibold text-navy">
              {booking.project ? [booking.project.city, booking.project.region].filter(Boolean).join(', ') : 'As agreed with professional'}
            </dd>
          </div>
        </dl>

        {booking.notes && (
          <div className="mt-4 rounded-lg bg-slate-50 p-3 text-sm text-slate-600">
            <span className="font-semibold text-navy">Notes: </span>
            {booking.notes}
          </div>
        )}

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <BookingActions bookingId={booking.id} status={booking.status} />
          {needsPayment && latestIntent && latestIntent.status !== 'CONFIRMED' && (
            <Link href={`/checkout/pay/${latestIntent.reference}`} className="text-sm font-semibold text-accent-dark hover:underline">
              Continue payment ({latestIntent.reference})
            </Link>
          )}
          {latestIntent && latestIntent.status === 'CONFIRMED' && (
            <span className="text-sm font-semibold text-emerald-600">Payment confirmed — {formatTZS(latestIntent.amount)}</span>
          )}
        </div>
      </div>

      {/* job timeline */}
      <div>
        <h2 className="text-lg font-bold text-navy">Job timeline</h2>
        {booking.jobUpdates.length === 0 ? (
          <p className="mt-2 text-sm text-slate-500">No updates yet — the professional will post progress here.</p>
        ) : (
          <ol className="mt-3 space-y-3 border-l-2 border-slate-200 pl-4">
            {booking.jobUpdates.map((u) => (
              <li key={u.id} className="relative">
                <span className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full bg-brand" aria-hidden="true" />
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge status={u.status} />
                  <span className="text-xs text-slate-400">{formatDateTime(u.createdAt)}</span>
                </div>
                {u.note && <p className="mt-1 text-sm text-slate-600">{u.note}</p>}
              </li>
            ))}
          </ol>
        )}
      </div>
    </div>
  );
}
