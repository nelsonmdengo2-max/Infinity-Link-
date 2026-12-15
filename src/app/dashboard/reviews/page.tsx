import { Star } from 'lucide-react';
import { db } from '@/lib/prisma';
import { getSession } from '@/lib/auth';
import { Stars } from '@/components/ui';
import { EmptyState } from '@/components/empty-state';
import { formatDateTime } from '@/lib/utils';

export const metadata = { title: 'My Reviews' };

export default async function DashboardReviewsPage() {
  const session = await getSession();
  if (!session) return null;
  const userId = session.user.id;

  const reviews = await db.review.findMany({
    where: { authorId: userId },
    orderBy: { createdAt: 'desc' },
    include: { responses: { select: { body: true, createdAt: true } } },
  });

  // Resolve review targets (products, shops, professionals) in one pass each.
  const productIds = reviews.filter((r) => r.targetType === 'PRODUCT').map((r) => r.targetId);
  const shopIds = reviews.filter((r) => r.targetType === 'SHOP').map((r) => r.targetId);
  const proIds = reviews.filter((r) => r.targetType === 'PROFESSIONAL').map((r) => r.targetId);

  const [products, shops, pros] = await Promise.all([
    productIds.length ? db.product.findMany({ where: { id: { in: productIds } }, select: { id: true, slug: true, title: true } }) : [],
    shopIds.length ? db.shop.findMany({ where: { id: { in: shopIds } }, select: { id: true, slug: true, name: true } }) : [],
    proIds.length ? db.professionalProfile.findMany({ where: { id: { in: proIds } }, select: { id: true, slug: true, displayName: true } }) : [],
  ]);

  const targetFor = (type: string, id: string): { label: string; href: string } | null => {
    if (type === 'PRODUCT') {
      const p = products.find((x) => x.id === id);
      return p ? { label: p.title, href: `/product/${p.slug}` } : null;
    }
    if (type === 'SHOP') {
      const s = shops.find((x) => x.id === id);
      return s ? { label: s.name, href: `/shop/${s.slug}` } : null;
    }
    if (type === 'PROFESSIONAL') {
      const p = pros.find((x) => x.id === id);
      return p ? { label: p.displayName, href: `/professionals/${p.slug}` } : null;
    }
    return null;
  };

  if (reviews.length === 0) {
    return (
      <EmptyState
        icon={Star}
        title="No reviews yet"
        description="After delivery or a completed job you can rate shops, products and professionals here."
      />
    );
  }

  return (
    <div className="space-y-3">
      {reviews.map((r) => {
        const target = targetFor(r.targetType, r.targetId);
        return (
          <div key={r.id} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex flex-wrap items-center gap-2">
              <Stars value={r.rating} />
              {target ? (
                <a href={target.href} className="text-sm font-semibold text-brand hover:underline">
                  {target.label}
                </a>
              ) : (
                <span className="text-sm text-slate-400">{r.targetType}</span>
              )}
              {r.verifiedPurchase && <span className="chip-il bg-teal-100 text-teal-600">Verified</span>}
              <span className="ml-auto text-xs text-slate-400">{formatDateTime(r.createdAt)}</span>
            </div>
            {r.comment && <p className="mt-2 text-sm text-slate-600">{r.comment}</p>}
            {r.responses.length > 0 && (
              <div className="mt-2 rounded-lg bg-slate-50 p-3 text-sm text-slate-600">
                <span className="font-semibold text-navy">Response: </span>
                {r.responses[0].body}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
