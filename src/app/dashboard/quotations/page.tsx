import Link from 'next/link';
import { FileText } from 'lucide-react';
import { db } from '@/lib/prisma';
import { getSession } from '@/lib/auth';
import { formatMoney } from '@/lib/constants';
import { StatusBadge } from '@/components/status-badge';
import { EmptyState } from '@/components/empty-state';
import { LinkButton } from '@/components/ui/button';
import { QuotationActions } from '@/app/account/actions';
import { formatDate } from '@/lib/utils';

export const metadata = { title: 'My Quotations' };

export default async function DashboardQuotationsPage() {
  const session = await getSession();
  if (!session) return null;

  const requests = await db.projectRequest.findMany({
    where: { customerId: session.user.id },
    orderBy: { createdAt: 'desc' },
    include: {
      quotations: {
        include: { professionalProfile: { select: { displayName: true, slug: true, verified: true } } },
        orderBy: { createdAt: 'desc' },
      },
    },
  });

  // ProjectRequest.categoryId is a plain scalar — resolve names separately.
  const catIds = [...new Set(requests.map((r) => r.categoryId))];
  const cats = catIds.length ? await db.professionalCategory.findMany({ where: { id: { in: catIds } }, select: { id: true, name: true } }) : [];
  const catName = new Map(cats.map((c) => [c.id, c.name]));

  if (requests.length === 0) {
    return (
      <EmptyState
        icon={FileText}
        title="No quotation requests yet"
        description="Describe your project and verified professionals will send you quotations."
        action={
          <LinkButton href="/request-quote" variant="accent">
            Request a quotation
          </LinkButton>
        }
      />
    );
  }

  return (
    <div className="space-y-4">
      {requests.map((pr) => (
        <div key={pr.id} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-bold text-navy">{pr.title}</span>
            <StatusBadge status={pr.status} />
            <span className="text-xs text-slate-500">
              {catName.get(pr.categoryId) ?? 'General'}
              {pr.city ? ` • ${pr.city}` : ''} • {formatDate(pr.createdAt)}
            </span>
          </div>
          {pr.description && <p className="mt-2 text-sm text-slate-600">{pr.description}</p>}

          <div className="mt-3 space-y-2">
            {pr.quotations.length === 0 ? (
              <div className="text-sm text-slate-500">Awaiting quotations from professionals…</div>
            ) : (
              pr.quotations.map((q) => (
                <div key={q.id} className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 p-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1 text-sm font-semibold text-navy">
                      <Link href={`/professionals/${q.professionalProfile.slug}`} className="hover:text-brand hover:underline">
                        {q.professionalProfile.displayName}
                      </Link>
                      {q.professionalProfile.verified && ' ✓'}
                    </div>
                    <div className="text-xs text-slate-500">
                      {q.timeline ? `${q.timeline} • ` : ''}
                      {q.message?.slice(0, 90) ?? ''}
                    </div>
                  </div>
                  <span className="ml-auto text-sm font-bold text-brand">{formatMoney(q.amount)}</span>
                  <StatusBadge status={q.status} />
                  {q.status === 'SENT' && pr.status !== 'AWARDED' && pr.status !== 'CANCELLED' && <QuotationActions quotationId={q.id} />}
                </div>
              ))
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
