import Link from 'next/link';
import { CreditCard } from 'lucide-react';
import { db } from '@/lib/prisma';
import { getSession } from '@/lib/auth';
import { formatTZS } from '@/lib/money';
import { StatusBadge } from '@/components/status-badge';
import { EmptyState } from '@/components/empty-state';
import { Table, Td, Th } from '@/components/ui/form';
import { formatDateTime } from '@/lib/utils';

export const metadata = { title: 'Payment History' };

export default async function DashboardPaymentsPage() {
  const session = await getSession();
  if (!session) return null;
  const userId = session.user.id;

  const intents = await db.paymentIntent.findMany({
    where: { OR: [{ order: { userId } }, { booking: { customerId: userId } }] },
    orderBy: { createdAt: 'desc' },
    take: 50,
    include: {
      order: { select: { orderNumber: true } },
      booking: { select: { bookingNumber: true } },
    },
  });

  if (intents.length === 0) {
    return (
      <EmptyState
        icon={CreditCard}
        title="No payments yet"
        description="Payments for orders and bookings will appear here with their live status."
      />
    );
  }

  return (
    <div className="space-y-6">
      <Table>
        <thead>
          <tr>
            <Th>Reference</Th>
            <Th>For</Th>
            <Th>Provider</Th>
            <Th>Status</Th>
            <Th>Date</Th>
            <Th className="text-right">Amount</Th>
          </tr>
        </thead>
        <tbody>
          {intents.map((i) => {
            const target = i.order
              ? { label: i.order.orderNumber, href: `/dashboard/orders` }
              : i.booking
                ? { label: i.booking.bookingNumber, href: `/dashboard/bookings` }
                : null;
            return (
              <tr key={i.id} className="hover:bg-slate-50">
                <Td className="font-mono text-xs font-semibold text-navy">{i.reference}</Td>
                <Td>
                  {target ? (
                    <Link href={target.href} className="text-slate-700 hover:text-brand hover:underline">
                      {target.label}
                    </Link>
                  ) : (
                    <span className="text-slate-400">—</span>
                  )}
                </Td>
                <Td className="text-slate-500">{i.provider}</Td>
                <Td>
                  <StatusBadge status={i.status} />
                </Td>
                <Td className="text-slate-500">{formatDateTime(i.createdAt)}</Td>
                <Td className="text-right font-bold text-navy">{formatTZS(i.amount)}</Td>
              </tr>
            );
          })}
        </tbody>
      </Table>
    </div>
  );
}
