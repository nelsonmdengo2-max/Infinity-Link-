import Link from 'next/link';
import { ShoppingBag } from 'lucide-react';
import { db } from '@/lib/prisma';
import { getSession } from '@/lib/auth';
import { formatTZS } from '@/lib/money';
import { StatusBadge } from '@/components/status-badge';
import { EmptyState } from '@/components/empty-state';
import { LinkButton } from '@/components/ui/button';
import { Table, Td, Th } from '@/components/ui/form';
import { formatDate } from '@/lib/utils';

export const metadata = { title: 'My Orders' };

export default async function DashboardOrdersPage() {
  const session = await getSession();
  if (!session) return null;

  const orders = await db.order.findMany({
    where: { userId: session.user.id },
    orderBy: { createdAt: 'desc' },
    include: { vendorOrders: true, paymentIntents: { orderBy: { createdAt: 'desc' }, take: 1 } },
  });

  if (orders.length === 0) {
    return (
      <EmptyState
        icon={ShoppingBag}
        title="No orders yet"
        description="When you order products they appear here with live status from each vendor."
        action={
          <LinkButton href="/products" variant="accent">
            Browse products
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
            <Th>Order</Th>
            <Th>Date</Th>
            <Th>Vendors</Th>
            <Th>Status</Th>
            <Th>Payment</Th>
            <Th className="text-right">Total</Th>
          </tr>
        </thead>
        <tbody>
          {orders.map((order) => (
            <tr key={order.id} className="hover:bg-slate-50">
              <Td>
                <Link href={`/dashboard/orders/${order.id}`} className="font-semibold text-brand hover:underline">
                  {order.orderNumber}
                </Link>
                {order.paymentIntents[0] && order.paymentStatus === 'UNPAID' && (
                  <Link
                    href={`/checkout/pay/${order.paymentIntents[0].reference}`}
                    className="mt-1 block text-xs font-semibold text-accent-dark hover:underline"
                  >
                    Pay now
                  </Link>
                )}
              </Td>
              <Td className="text-slate-500">{formatDate(order.createdAt)}</Td>
              <Td className="text-slate-500">{order.vendorOrders.length}</Td>
              <Td>
                <StatusBadge status={order.status} />
              </Td>
              <Td>
                <StatusBadge status={order.paymentStatus} />
              </Td>
              <Td className="text-right font-bold text-navy">{formatTZS(order.total)}</Td>
            </tr>
          ))}
        </tbody>
      </Table>
    </div>
  );
}
