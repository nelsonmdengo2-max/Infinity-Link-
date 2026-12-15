import Link from 'next/link';
import { ArrowRight, BadgeCheck, PackageCheck, ShieldCheck, Truck } from 'lucide-react';
import { getT } from '@/lib/i18n';
import { db } from '@/lib/prisma';
import { moneyNum } from '@/lib/money';
import { ProductCard, ProCard, ShopCard, type ProductCardData } from '@/components/cards';
import { LinkButton } from '@/components/ui/button';
import { PageSkeleton } from '@/components/page-skeleton';

export default async function HomePage() {
  const t = await getT();

  const [rootCategories, featured, topPros, featuredVendors] = await Promise.all([
    db.productCategory.findMany({ where: { parentId: null }, orderBy: { name: 'asc' } }),
    db.product.findMany({
      where: { status: 'PUBLISHED' },
      orderBy: [{ featured: 'desc' }, { createdAt: 'desc' }],
      take: 8,
      include: {
        images: { orderBy: { sortOrder: 'asc' }, take: 1 },
        vendorProfile: { include: { shop: true } },
        inventory: true,
      },
    }),
    db.professionalProfile.findMany({
      where: { status: 'APPROVED' },
      orderBy: [{ rating: 'desc' }, { createdAt: 'asc' }],
      take: 4,
    }),
    db.vendorProfile.findMany({
      where: { status: 'APPROVED' },
      orderBy: [{ featured: 'desc' }, { verified: 'desc' }, { createdAt: 'asc' }],
      take: 4,
      include: { shop: true },
    }),
  ]);

  const productIds = featured.map((p) => p.id);
  const vendorIds = featuredVendors.map((v) => v.id);

  const [productRatings, categoryCounts, productCounts] = await Promise.all([
    productIds.length
      ? db.review.groupBy({ by: ['targetId'], where: { targetType: 'PRODUCT', targetId: { in: productIds } }, _avg: { rating: true } })
      : Promise.resolve([]),
    rootCategories.length
      ? db.productCategory.groupBy({ by: ['parentId'], where: { parentId: { in: rootCategories.map((c) => c.id) } }, _count: true })
      : Promise.resolve([]),
    vendorIds.length
      ? db.product.groupBy({ by: ['vendorProfileId'], where: { vendorProfileId: { in: vendorIds }, status: 'PUBLISHED' }, _count: true })
      : Promise.resolve([]),
  ]);

  const ratingMap = new Map(productRatings.map((r) => [r.targetId, r._avg.rating ?? 0]));
  const categoryCountMap = new Map(categoryCounts.map((c) => [c.parentId, c._count]));
  const productCountMap = new Map(productCounts.map((c) => [c.vendorProfileId, c._count]));

  const featuredCards: ProductCardData[] = featured.map((p) => ({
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

  const categoryColor: Record<string, { from: string; to: string }> = {
    glass: { from: '#14B8A6', to: '#0F766E' },
    aluminium: { from: '#475569', to: '#1E293B' },
    alcobond: { from: '#D97706', to: '#92400E' },
    systems: { from: '#1D4ED8', to: '#0B1F3A' },
    other: { from: '#64748B', to: '#334155' },
  };

  const trust = [
    { icon: BadgeCheck, title: t('trust.1.title'), desc: t('trust.1.desc') },
    { icon: ShieldCheck, title: t('trust.2.title'), desc: t('trust.2.desc') },
    { icon: Truck, title: t('trust.3.title'), desc: t('trust.3.desc') },
    { icon: PackageCheck, title: t('trust.4.title'), desc: t('trust.4.desc') },
  ];

  const steps = [
    { n: '1', title: t('how.1.title'), desc: t('how.1.desc') },
    { n: '2', title: t('how.2.title'), desc: t('how.2.desc') },
    { n: '3', title: t('how.3.title'), desc: t('how.3.desc') },
  ];

  return (
    <>
      {/* Hero */}
      <section className="w-full min-w-0 overflow-hidden bg-navy text-white">
        <div className="mx-auto grid w-full min-w-0 max-w-7xl grid-cols-1 gap-8 px-4 py-10 sm:gap-10 sm:py-14 lg:grid-cols-2 lg:items-center lg:py-24">
          <div className="min-w-0 max-w-full">
            <p className="inline-flex max-w-full items-center gap-2 rounded-full border border-white/20 bg-white/5 px-3 py-1 text-xs font-medium text-teal-200">
              <BadgeCheck className="h-4 w-4" aria-hidden="true" />
              {t('hero.badge')}
            </p>
            <h1 className="mt-5 max-w-full break-words text-3xl font-bold leading-tight sm:text-4xl lg:text-[2.75rem]">{t('hero.title')}</h1>
            <p className="mt-4 max-w-xl break-words text-sm leading-6 text-slate-300 sm:text-base">{t('hero.subtitle')}</p>
            <form action="/products" className="mt-6 max-w-xl" role="search">
              <div className="flex overflow-hidden rounded-xl bg-white p-1.5 shadow-lg">
                <input
                  type="search"
                  name="q"
                  placeholder={t('search.placeholder')}
                  className="min-w-0 flex-1 bg-transparent px-3 text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none"
                />
                <button type="submit" className="rounded-lg bg-accent px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-accent-dark">
                  {t('common.search')}
                </button>
              </div>
            </form>
            <div className="mt-6 flex flex-wrap gap-3">
              <LinkButton href="/products" variant="accent" size="lg">
                {t('hero.cta.shop')}
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </LinkButton>
              <LinkButton href="/professionals" size="lg" className="border border-white/30 bg-white/10 text-white hover:bg-white/20 hover:text-white">
                {t('hero.cta.hire')}
              </LinkButton>
            </div>
          </div>
          <div className="grid min-w-0 grid-cols-2 gap-3 sm:gap-4">
            {[
              { k: '500+', v: 'Verified products' },
              { k: '120+', v: 'Active professionals' },
              { k: '2', v: 'Regions covered daily' },
              { k: '10/15%', v: 'Commission only, free registration' },
            ].map((stat) => (
              <div key={stat.v} className="min-w-0 rounded-xl border border-white/10 bg-white/5 p-3 sm:p-5">
                <p className="break-words text-xl font-bold text-accent sm:text-2xl">{stat.k}</p>
                <p className="mt-1 break-words text-xs leading-5 text-slate-300 sm:text-sm">{stat.v}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Categories */}
      <section className="mx-auto max-w-7xl px-4 py-12 lg:py-16">
        <div className="flex items-end justify-between">
          <div>
            <h2 className="text-xl font-bold text-navy sm:text-2xl">{t('section.categories')}</h2>
            <p className="mt-1 text-sm text-slate-500">{t('section.categories.sub')}</p>
          </div>
          <Link href="/products" className="hidden text-sm font-semibold text-brand hover:underline sm:block">
            {t('common.viewAll')}
          </Link>
        </div>
        <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
          {rootCategories.map((cat) => {
            const color = categoryColor[cat.slug] ?? categoryColor.other;
            const count = categoryCountMap.get(cat.id) ?? 0;
            return (
              <Link
                key={cat.id}
                href={`/products?category=${cat.slug}`}
                className="group overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm transition-shadow hover:shadow-md"
              >
                <div className="flex h-24 items-center justify-center text-2xl font-bold text-white" style={{ background: `linear-gradient(135deg, ${color.from}, ${color.to})` }}>
                  {cat.name.charAt(0)}
                </div>
                <div className="p-3">
                  <p className="text-sm font-semibold text-slate-900 group-hover:text-brand">{cat.name}</p>
                  <p className="text-xs text-slate-500">{count} subcategories</p>
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Featured products */}
      <section className="bg-surface py-12 lg:py-16">
        <div className="mx-auto max-w-7xl px-4">
          <div className="flex items-end justify-between">
            <div>
              <h2 className="text-xl font-bold text-navy sm:text-2xl">{t('section.featured')}</h2>
              <p className="mt-1 text-sm text-slate-500">{t('section.featured.sub')}</p>
            </div>
            <Link href="/products" className="hidden text-sm font-semibold text-brand hover:underline sm:block">
              {t('common.viewAll')}
            </Link>
          </div>
          {featuredCards.length === 0 ? (
            <p className="mt-8 rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">{t('common.empty')}</p>
          ) : (
            <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
              {featuredCards.map((p) => (
                <ProductCard key={p.id} product={p} />
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Shops + Professionals */}
      <section className="mx-auto max-w-7xl px-4 py-12 lg:py-16">
        <div className="grid gap-10 lg:grid-cols-2">
          <div>
            <div className="flex items-end justify-between">
              <div>
                <h2 className="text-xl font-bold text-navy sm:text-2xl">{t('section.shops')}</h2>
                <p className="mt-1 text-sm text-slate-500">{t('shops.subtitle')}</p>
              </div>
              <Link href="/shops" className="hidden text-sm font-semibold text-brand hover:underline sm:block">
                {t('common.viewAll')}
              </Link>
            </div>
            <div className="mt-6 space-y-4">
              {featuredVendors.map((vendor) => (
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
                    productCount: productCountMap.get(vendor.id) ?? 0,
                  }}
                />
              ))}
              {featuredVendors.length === 0 && <p className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center text-sm text-slate-500">{t('common.empty')}</p>}
            </div>
          </div>
          <div>
            <div className="flex items-end justify-between">
              <div>
                <h2 className="text-xl font-bold text-navy sm:text-2xl">{t('section.pros')}</h2>
                <p className="mt-1 text-sm text-slate-500">{t('section.pros.sub')}</p>
              </div>
              <Link href="/professionals" className="hidden text-sm font-semibold text-brand hover:underline sm:block">
                {t('common.viewAll')}
              </Link>
            </div>
            <div className="mt-6 space-y-4">
              {topPros.map((pro) => (
                <ProCard
                  key={pro.id}
                  pro={{
                    displayName: pro.displayName,
                    slug: pro.slug,
                    avatarUrl: pro.avatarUrl,
                    headline: pro.headline,
                    city: pro.city,
                    region: pro.region,
                    verified: pro.verified,
                    rating: pro.rating,
                    experienceYears: pro.experienceYears,
                    hourlyRateFrom: pro.hourlyRateFrom,
                  }}
                />
              ))}
              {topPros.length === 0 && <p className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center text-sm text-slate-500">{t('common.empty')}</p>}
            </div>
          </div>
        </div>
      </section>

      {/* How it works */}
      <section id="how-it-works" className="bg-navy py-12 text-white lg:py-16">
        <div className="mx-auto max-w-7xl px-4">
          <h2 className="text-center text-xl font-bold sm:text-2xl">{t('section.how')}</h2>
          <div className="mt-8 grid gap-6 md:grid-cols-3">
            {steps.map((step) => (
              <div key={step.n} className="rounded-xl border border-white/10 bg-white/5 p-6">
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-accent text-base font-bold text-white">{step.n}</span>
                <h3 className="mt-4 text-base font-semibold">{step.title}</h3>
                <p className="mt-2 text-sm leading-6 text-slate-300">{step.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Trust */}
      <section className="mx-auto max-w-7xl px-4 py-12 lg:py-16">
        <h2 className="text-center text-xl font-bold text-navy sm:text-2xl">{t('section.trust')}</h2>
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {trust.map((item) => (
            <div key={item.title} className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
              <span className="flex h-11 w-11 items-center justify-center rounded-lg bg-accent/10">
                <item.icon className="h-5 w-5 text-accent" aria-hidden="true" />
              </span>
              <h3 className="mt-4 text-sm font-semibold text-slate-900">{item.title}</h3>
              <p className="mt-1.5 text-sm leading-6 text-slate-500">{item.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Vendor / Pro CTA */}
      <section className="mx-auto max-w-7xl px-4 pb-16">
        <div className="grid gap-4 md:grid-cols-2">
          <div className="rounded-xl bg-navy p-8 text-white">
            <h3 className="text-lg font-bold">{t('cta.vendor.title')}</h3>
            <p className="mt-2 text-sm text-slate-300">{t('cta.vendor.sub')}</p>
            <LinkButton href="/register?role=vendor" variant="accent" className="mt-6">
              {t('cta.start')}
            </LinkButton>
          </div>
          <div className="rounded-xl border border-accent/30 bg-accent/10 p-8">
            <h3 className="text-lg font-bold text-navy">{t('cta.pro.title')}</h3>
            <p className="mt-2 text-sm text-slate-600">{t('cta.pro.sub')}</p>
            <LinkButton href="/register?role=professional" className="mt-6">
              {t('cta.start')}
            </LinkButton>
          </div>
        </div>
      </section>
    </>
  );
}

export function Loading() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-10">
      <PageSkeleton />
    </div>
  );
}
