import { MapPin } from 'lucide-react';
import { db } from '@/lib/prisma';
import { getSession } from '@/lib/auth';
import { EmptyState } from '@/components/empty-state';
import { LinkButton } from '@/components/ui/button';
import { formatDate } from '@/lib/utils';

export const metadata = { title: 'Addresses' };

export default async function DashboardAddressesPage() {
  const session = await getSession();
  if (!session) return null;
  const userId = session.user.id;

  // Delivery addresses captured on past orders (most recent first).
  const orders = await db.order.findMany({
    where: { userId },
    orderBy: { createdAt: 'desc' },
    take: 20,
    select: { recipientName: true, phone: true, region: true, city: true, street: true, createdAt: true },
  });

  const seen = new Set<string>();
  const addresses = orders
    .map((o) => ({ ...o, key: `${o.recipientName}|${o.region}|${o.city}|${o.street}` }))
    .filter((a) => {
      if (seen.has(a.key)) return false;
      seen.add(a.key);
      return true;
    });

  if (addresses.length === 0) {
    return (
      <EmptyState
        icon={MapPin}
        title="No saved addresses yet"
        description="Delivery details you enter at checkout are remembered here for faster repeat orders."
        action={
          <LinkButton href="/products" variant="accent">
            Start shopping
          </LinkButton>
        }
      />
    );
  }

  return (
    <div className="space-y-3">
      <p className="text-sm text-slate-500">
        Addresses from your past orders. At checkout you can reuse them or enter new delivery details each time.
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        {addresses.map((a) => (
          <div key={a.key} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-center gap-2">
              <MapPin className="h-4 w-4 text-brand" aria-hidden="true" />
              <span className="text-sm font-bold text-navy">{a.recipientName}</span>
            </div>
            <div className="mt-2 text-sm text-slate-600">
              {a.street ? `${a.street}, ` : ''}
              {a.city}
              {a.region ? `, ${a.region}` : ''}
            </div>
            <div className="mt-1 text-xs text-slate-500">
              {a.phone} • last used {formatDate(a.createdAt)}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
