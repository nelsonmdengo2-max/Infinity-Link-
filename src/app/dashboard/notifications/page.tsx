import Link from 'next/link';
import { Bell } from 'lucide-react';
import { db } from '@/lib/prisma';
import { getSession } from '@/lib/auth';
import { EmptyState } from '@/components/empty-state';
import { MarkAllReadButton } from './mark-all-read';
import { formatDateTime } from '@/lib/utils';

export const metadata = { title: 'Notifications' };

export default async function DashboardNotificationsPage() {
  const session = await getSession();
  if (!session) return null;

  const items = await db.notification.findMany({
    where: { userId: session.user.id },
    orderBy: { createdAt: 'desc' },
    take: 50,
  });
  const unread = items.filter((n) => !n.readAt).length;

  if (items.length === 0) {
    return (
      <EmptyState
        icon={Bell}
        title="No notifications yet"
        description="Order updates, payment confirmations and booking alerts will appear here."
      />
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-sm text-slate-500">{unread} unread of {items.length}</p>
        <MarkAllReadButton hasUnread={unread > 0} />
      </div>
      <ul className="space-y-2">
        {items.map((n) => (
          <li
            key={n.id}
            className={`rounded-xl border p-4 shadow-sm ${n.readAt ? 'border-slate-200 bg-white' : 'border-brand/40 bg-brand/5'}`}
          >
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-bold text-navy">{n.title}</span>
              <span className="chip-il bg-slate-100 text-slate-600">{n.type}</span>
              {!n.readAt && <span className="h-2 w-2 rounded-full bg-accent" aria-hidden="true" />}
              <span className="ml-auto text-xs text-slate-400">{formatDateTime(n.createdAt)}</span>
            </div>
            <p className="mt-1 text-sm text-slate-600">{n.body}</p>
            {n.link && (
              <Link href={n.link} className="mt-2 inline-block text-sm font-semibold text-brand hover:underline">
                View →
              </Link>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
