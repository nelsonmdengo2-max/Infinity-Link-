import { Store } from 'lucide-react';
import { getT } from '@/lib/i18n';
import { db } from '@/lib/prisma';
import { ShopCard } from '@/components/cards';
import { EmptyState } from '@/components/empty-state';
import { PageSkeleton } from '@/components/page-skeleton';
import Link from 'next/link';

export const metadata = { title: 'Shops' };

export default async function ShopsPage() {
  const t = await getT();

  const vendors = await db.vendorProfile.findMany({
    where: { status: 'APPROVED' },
    orderBy: [{ featured: 'desc' }, { verified: 'desc' }, { createdAt: 'asc' }],
    include: { shop: true },
  });

  const vendorIds = vendors.map((v) => v.id);
  const productCounts = vendorIds.length
    ? await db.product.groupBy({
        by: ['vendorProfileId'],
        where: { vendorProfileId: { in: vendorIds }, status: 'PUBLISHED' },
        _count: true,
      })
    : [];
  const countMap = new Map(productCounts.map((c) => [c.vendorProfileId, c._count]));

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 lg:py-14">
      <header className="max-w-2xl">
        <h1 className="text-2xl font-bold text-navy sm:text-3xl">{t('shops.title')}</h1>
        <p className="mt-2 text-sm text-slate-500">{t('shops.subtitle')}</p>
      </header>

      {vendors.length === 0 ? (
        <div className="mt-10">
          <EmptyState
            icon={Store}
            title={t('common.empty')}
            description="No approved shops yet. Approved vendors appear here automatically."
            action={
              <Link href="/products" className="text-sm font-semibold text-brand hover:underline">
                Browse products instead
              </Link>
            }
          />
        </div>
      ) : (
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {vendors.map((vendor) => (
            <ShopCard
              key={vendor.id}
              shop={{
                name: vendor.shop?.name ?? vendor.businessName,
                slug: vendor.shop?.slug ?? vendor.slug,
                logoUrl: vendor.logoUrl,
                region: vendor.region,
                city: vendor.city,
                verified: vendor.verified,
                rating: vendor.shop?.rating ?? 0,
                productCount: countMap.get(vendor.id) ?? 0,
              }}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export function Loading() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-10">
      <PageSkeleton />
    </div>
  );
}
