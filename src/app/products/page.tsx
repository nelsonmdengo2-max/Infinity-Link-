import Link from 'next/link';
import { SearchX } from 'lucide-react';
import { getT } from '@/lib/i18n';
import { db } from '@/lib/prisma';
import type { Prisma } from '@prisma/client';
import { ProductCard, type ProductCardData } from '@/components/cards';
import { EmptyState } from '@/components/empty-state';
import { Pagination } from '@/components/pagination';
import { Button } from '@/components/ui/button';
import { Field, Input, Select } from '@/components/ui/form';
import { PageSkeleton } from '@/components/page-skeleton';

export const metadata = { title: 'Products' };

const PAGE_SIZE = 12;

function one(value: string | string[] | undefined): string {
  return Array.isArray(value) ? (value[0] ?? '') : (value ?? '');
}

export default async function ProductsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const t = await getT();
  const sp = await searchParams;
  const q = one(sp.q).trim();
  const categorySlug = one(sp.category).trim();
  const minRaw = one(sp.min).trim();
  const maxRaw = one(sp.max).trim();
  const region = one(sp.region).trim();
  const page = Math.max(1, Number(one(sp.page)) || 1);

  const categories = await db.productCategory.findMany({ orderBy: [{ parentId: 'asc' }, { name: 'asc' }] });
  const regions = await db.vendorProfile.findMany({
    where: { status: 'APPROVED', region: { not: null } },
    select: { region: true },
    distinct: ['region'],
  });

  const where: Prisma.ProductWhereInput = { status: 'PUBLISHED' };
  if (q) {
    where.OR = [
      { title: { contains: q, mode: 'insensitive' } },
      { description: { contains: q, mode: 'insensitive' } },
    ];
  }
  if (categorySlug) {
    const cat = await db.productCategory.findUnique({ where: { slug: categorySlug }, include: { children: true } });
    if (cat) {
      where.categoryId = { in: [cat.id, ...cat.children.map((c) => c.id)] };
    }
  }
  const price: Prisma.DecimalFilter = {};
  if (minRaw && Number(minRaw) > 0) price.gte = minRaw;
  if (maxRaw && Number(maxRaw) > 0) price.lte = maxRaw;
  if (Object.keys(price).length > 0) where.price = price;
  if (region) where.vendorProfile = { status: 'APPROVED', region };

  const [total, products] = await Promise.all([
    db.product.count({ where }),
    db.product.findMany({
      where,
      orderBy: [{ featured: 'desc' }, { createdAt: 'desc' }],
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      include: {
        images: { orderBy: { sortOrder: 'asc' }, take: 1 },
        vendorProfile: { include: { shop: true } },
        inventory: true,
      },
    }),
  ]);

  const ids = products.map((p) => p.id);
  const ratings = ids.length
    ? await db.review.groupBy({ by: ['targetId'], where: { targetType: 'PRODUCT', targetId: { in: ids } }, _avg: { rating: true } })
    : [];
  const ratingMap = new Map(ratings.map((r) => [r.targetId, r._avg.rating ?? 0]));

  const cards: ProductCardData[] = products.map((p) => ({
    id: p.id,
    title: p.title,
    slug: p.slug,
    price: p.price,
    compareAtPrice: p.compareAtPrice,
    imageUrl: p.images[0]?.url ?? null,
    shopName: p.vendorProfile.shop?.name ?? p.vendorProfile.businessName,
    region: p.vendorProfile.region,
    rating: ratingMap.get(p.id) ?? null,
    inStock: (p.inventory?.quantity ?? 1) > 0,
    featured: p.featured,
  }));

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const categoryOptions = categories.map((c) => ({ value: c.slug, label: c.parentId ? `- ${c.name}` : c.name }));
  const filterParams = {
    q: q || undefined,
    category: categorySlug || undefined,
    min: minRaw || undefined,
    max: maxRaw || undefined,
    region: region || undefined,
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 lg:py-10">
      <h1 className="text-2xl font-bold text-navy">{t('products.title')}</h1>
      <p className="mt-1 text-sm text-slate-500">
        {total} {t('products.results')}
      </p>

      <div className="mt-6 grid gap-6 lg:grid-cols-[260px_1fr]">
        <form method="get" action="/products" className="h-fit rounded-xl border border-slate-200 bg-white p-5 lg:sticky lg:top-24">
          <h2 className="text-sm font-bold uppercase tracking-wide text-slate-500">{t('products.filters')}</h2>
          <div className="mt-4">
            <Field label={t('common.search')} htmlFor="filter-q">
              <Input id="filter-q" type="search" name="q" defaultValue={q} placeholder={t('search.placeholder')} />
            </Field>
            <Field label={t('products.category')} htmlFor="filter-category">
              <Select id="filter-category" name="category" defaultValue={categorySlug}>
                <option value="">All categories</option>
                {categoryOptions.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </Select>
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label={t('products.minPrice')} htmlFor="filter-min">
                <Input id="filter-min" name="min" inputMode="numeric" defaultValue={minRaw} placeholder="0" />
              </Field>
              <Field label={t('products.maxPrice')} htmlFor="filter-max">
                <Input id="filter-max" name="max" inputMode="numeric" defaultValue={maxRaw} placeholder="5000000" />
              </Field>
            </div>
            <Field label={t('common.region')} htmlFor="filter-region">
              <Select id="filter-region" name="region" defaultValue={region}>
                <option value="">All regions</option>
                {regions.map((r) => (
                  <option key={r.region} value={r.region ?? ''}>
                    {r.region}
                  </option>
                ))}
              </Select>
            </Field>
            <Button type="submit" className="mt-2 w-full">
              {t('products.apply')}
            </Button>
            <Link href="/products" className="mt-2 block rounded-lg border border-slate-300 py-2 text-center text-sm font-semibold text-slate-600 hover:border-brand hover:text-brand">
              {t('products.clear')}
            </Link>
          </div>
        </form>

        <div>
          {cards.length === 0 ? (
            <EmptyState
              icon={SearchX}
              title={t('common.empty')}
              description="No products match your filters. Try different keywords, a wider price range or another region."
            />
          ) : (
            <>
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-4">
                {cards.map((p) => (
                  <ProductCard key={p.id} product={p} />
                ))}
              </div>
              <Pagination page={page} totalPages={totalPages} basePath="/products" params={filterParams} />
            </>
          )}
        </div>
      </div>
    </div>
  );
}
