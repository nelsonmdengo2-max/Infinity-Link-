import Link from 'next/link';
import { Calendar } from 'lucide-react';
import { db } from '@/lib/prisma';
import { getSession } from '@/lib/auth';
import { formatTZS } from '@/lib/money';
import { StatusBadge } from '@/components/status-badge';
import { EmptyState } from '@/components/empty-state';
import { LinkButton } from '@/components/ui/button';
import { Table, Td, Th } from '@/components/ui/form';
import { formatDate } from '@/lib/utils';

export const metadata = { title: 'My Bookings' };

export default async function DashboardBookingsPage() {
  const session = await getSession();
  if (!session) return null;

  const bookings = await db.booking.findMany({
    where: { customerId: session.user.id },
    orderBy: { createdAt: 'desc' },
    include: {
      professional: { select: { displayName: true, slug: true } },
      service: { select: { title: true } },
      project: { select: { title: true } },
    },
  });

  if (bookings.length === 0) {
    return (
      <EmptyState
        icon={Calendar}
        title="No bookings yet"
        description="Book a verified professional for installation, fabrication or construction work."
        action={
          <LinkButton href="/services" variant="accent">
            Browse services
          </LinkButton>
        }
      />
    );
  }

  return (
    <div className="space-y-6">
      <Table>
        <thead>
          <tr>
            <Th>Booking</Th>
            <Th>Service</Th>
            <Th>Professional</Th>
            <Th>Preferred date</Th>
            <Th>Status</Th>
            <Th className="text-right">Agreed amount</Th>
          </tr>
        </thead>
        <tbody>
          {bookings.map((b) => {
            const needsPayment = b.status === 'PAYMENT_PENDING' || b.status === 'ACCEPTED';
            return (
              <tr key={b.id} className="hover:bg-slate-50">
                <Td>
                  <Link href={`/dashboard/bookings/${b.id}`} className="font-semibold text-brand hover:underline">
                    {b.bookingNumber}
                  </Link>
                  {needsPayment && (
                    <Link href={`/dashboard/bookings/${b.id}`} className="mt-1 block text-xs font-semibold text-accent-dark hover:underline">
                      Pay now
                    </Link>
                  )}
                </Td>
                <Td className="text-slate-500">{b.service?.title ?? b.project?.title ?? 'Professional service'}</Td>
                <Td>
                  <Link href={`/professionals/${b.professional.slug}`} className="text-slate-700 hover:text-brand hover:underline">
                    {b.professional.displayName}
                  </Link>
                </Td>
                <Td className="text-slate-500">{b.scheduledDate ? formatDate(b.scheduledDate) : 'To be agreed'}</Td>
                <Td>
                  <StatusBadge status={b.status} />
                </Td>
                <Td className="text-right font-bold text-navy">{b.agreedAmount ? formatTZS(b.agreedAmount) : '—'}</Td>
              </tr>
            );
          })}
        </tbody>
      </Table>
    </div>
  );
}
