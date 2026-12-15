import { notFound } from 'next/navigation';
import { BadgeCheck, Clock, MapPin, Package, Truck } from 'lucide-react';
import { getT } from '@/lib/i18n';
import { db } from '@/lib/prisma';
import { moneyNum } from '@/lib/money';
import { ProductCard, type ProductCardData } from '@/components/cards';
import { StarRating } from '@/components/star-rating';
import { EmptyState } from '@/components/empty-state';
import { ReviewForm } from '@/components/review-form';
import { Badge } from '@/components/ui/form';
import { LinkButton } from '@/components/ui/button';
import { getSession } from '@/lib/auth';
import { formatDate } from '@/lib/utils';
import { PageSkeleton } from '@/components/page-skeleton';

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const shop = await db.shop.findUnique({ where: { slug }, select: { name: true } });
  return { title: shop?.name ?? 'Shop' };
}

export default async function ShopPage({ params }: { params: Promise<{ slug: string }> }) {
  const [{ slug }, t, session] = await Promise.all([params, getT(), getSession()]);

  const shop = await db.shop.findUnique({
    where: { slug },
    include: {
      vendorProfile: { include: { user: { select: { id: true, name: true } } } },
      hours: { orderBy: { weekday: 'asc' } },
    },
  });
  if (!shop || shop.status !== 'ACTIVE' || shop.vendorProfile.status !== 'APPROVED') notFound();

  const vendor = shop.vendorProfile;

  const products = await db.product.findMany({
    where: { vendorProfileId: vendor.id, status: 'PUBLISHED' },
    orderBy: [{ featured: 'desc' }, { createdAt: 'desc' }],
    take: 24,
    include: { images: { orderBy: { sortOrder: 'asc' }, take: 1 }, inventory: true },
  });
  const [reviews, reviewAgg, productRatings] = await Promise.all([
    db.review.findMany({
      where: { targetType: 'SHOP', targetId: vendor.id },
      include: { author: true, responses: true },
      orderBy: { createdAt: 'desc' },
      take: 20,
    }),
    db.review.aggregate({ _avg: { rating: true }, _count: true, where: { targetType: 'SHOP', targetId: vendor.id } }),
    db.review.groupBy({
      by: ['targetId'],
      where: { targetType: 'PRODUCT', targetId: { in: products.map((p) => p.id) } },
      _avg: { rating: true },
    }),
  ]);

  const ratingMap = new Map(productRatings.map((r) => [r.targetId, r._avg.rating ?? 0]));
  const cards: ProductCardData[] = products.map((p) => ({
    id: p.id,
    title: p.title,
    slug: p.slug,
    price: p.price,
    compareAtPrice: p.compareAtPrice,
    imageUrl: p.images[0]?.url ?? null,
    shopName: shop.name,
    region: vendor.region,
    rating: ratingMap.get(p.id) ?? null,
    inStock: (p.inventory?.quantity ?? 1) > 0,
    featured: p.featured,
  }));

  const shopRating = reviewAgg._avg.rating ?? moneyNum(shop.rating);
  const back = `/shop/${shop.slug}`;

  return (
    <div>
      {/* Cover */}
      <div
        className="h-40 w-full bg-navy bg-cover bg-center sm:h-56"
        style={vendor.coverUrl ? { backgroundImage: `url(${vendor.coverUrl})` } : undefined}
      />
      <div className="mx-auto max-w-7xl px-4">
        <div className="-mt-10 flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between sm:p-6">
          <div className="flex items-center gap-4">
            <span className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
              {vendor.logoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={vendor.logoUrl} alt={shop.name} className="h-full w-full object-cover" />
              ) : (
                <span className="text-2xl font-bold text-slate-400">{shop.name.charAt(0)}</span>
              )}
            </span>
            <div>
              <h1 className="flex items-center gap-2 text-xl font-bold text-navy sm:text-2xl">
                {shop.name}
                {vendor.verified && (
                  <span className="inline-flex items-center gap-1 text-sm font-semibold text-teal-600">
                    <BadgeCheck className="h-5 w-5" aria-hidden="true" /> Verified
                  </span>
                )}
              </h1>
              <p className="mt-1 flex items-center gap-1.5 text-sm text-slate-500">
                <MapPin className="h-4 w-4" aria-hidden="true" />
                {[vendor.address, vendor.city, vendor.region].filter(Boolean).join(', ') || 'Tanzania'}
              </p>
              <div className="mt-1.5 flex items-center gap-2">
                <StarRating value={shopRating} />
                <span className="text-xs text-slate-500">
                  {shopRating.toFixed(1)} ({reviewAgg._count} reviews)
                </span>
              </div>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {shop.deliveryMethods.map((method) => (
              <Badge key={method} tone="teal">
                {method === 'VENDOR_MANAGED' ? 'Vendor delivery' : method === 'PLATFORM_MANAGED' ? 'Platform delivery' : method === 'PICKUP' ? 'Pickup' : method}
              </Badge>
            ))}
          </div>
        </div>

        {shop.description && (
          <p className="mt-6 max-w-3xl whitespace-pre-line text-sm leading-6 text-slate-600">{shop.description}</p>
        )}

        <div className="mt-6 grid gap-4 lg:grid-cols-[280px_1fr]">
          {/* Sidebar info */}
          <aside className="space-y-4">
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <h2 className="flex items-center gap-2 text-sm font-bold text-navy">
                <Clock className="h-4 w-4 text-accent" aria-hidden="true" /> Operating hours
              </h2>
              {shop.hours.length === 0 ? (
                <p className="mt-3 text-xs text-slate-500">Contact the shop for opening hours.</p>
              ) : (
                <ul className="mt-3 space-y-1.5 text-xs">
                  {WEEKDAYS.map((day, i) => {
                    const hour = shop.hours.find((h) => h.weekday === i);
                    return (
                      <li key={day} className="flex justify-between gap-2">
                        <span className="text-slate-500">{day}</span>
                        <span className={hour ? 'font-medium text-slate-800' : 'text-slate-400'}>
                          {hour ? `${hour.openTime} - ${hour.closeTime}` : 'Closed'}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <h2 className="flex items-center gap-2 text-sm font-bold text-navy">
                <Truck className="h-4 w-4 text-accent" aria-hidden="true" /> Delivery
              </h2>
              <p className="mt-2 text-xs leading-5 text-slate-500">
                Delivery fees depend on your region and are calculated at checkout. Dar es Salaam from TZS 5,000;
                other regions from TZS 8,000.
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <h2 className="flex items-center gap-2 text-sm font-bold text-navy">
                <Package className="h-4 w-4 text-accent" aria-hidden="true" /> Inventory
              </h2>
              <p className="mt-2 text-sm text-slate-600">{products.length} products published</p>
            </div>
          </aside>

          {/* Products */}
          <section>
            <h2 className="text-lg font-bold text-navy">Products from this shop</h2>
            {cards.length === 0 ? (
              <div className="mt-4">
                <EmptyState icon={Package} title="No products yet" description="This shop has not published any products yet." />
              </div>
            ) : (
              <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3">
                {cards.map((p) => (
                  <ProductCard key={p.id} product={p} />
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Reviews */}
        <section id="reviews" className="mt-12 pb-16">
          <h2 className="text-lg font-bold text-navy">Shop reviews</h2>
          <div className="mt-4 grid gap-6 lg:grid-cols-[1fr_360px]">
            <div className="space-y-4">
              {reviews.length === 0 ? (
                <EmptyState title="No shop reviews yet" description="Customers can rate this shop after ordering." />
              ) : (
                reviews.map((review) => (
                  <article key={review.id} className="rounded-xl border border-slate-200 bg-white p-4">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-navy text-xs font-bold text-white">
                          {review.author.name.charAt(0).toUpperCase()}
                        </span>
                        <div>
                          <p className="text-sm font-semibold text-slate-900">{review.author.name}</p>
                          <p className="text-xs text-slate-500">{formatDate(review.createdAt)}</p>
                        </div>
                      </div>
                      <StarRating value={review.rating} />
                    </div>
                    <p className="mt-3 text-sm leading-6 text-slate-700">{review.comment}</p>
                    {review.responses.map((resp) => (
                      <div key={resp.id} className="mt-3 rounded-lg bg-slate-50 p-3 text-sm text-slate-600">
                        <p className="text-xs font-semibold text-navy">Response from {shop.name}</p>
                        <p className="mt-1">{resp.body}</p>
                      </div>
                    ))}
                  </article>
                ))
              )}
            </div>
            <div>
              {session ? (
                <ReviewForm targetType="SHOP" targetId={vendor.id} back={back} />
              ) : (
                <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center">
                  <p className="text-sm text-slate-600">Log in to review this shop.</p>
                  <LinkButton href={`/login?next=${encodeURIComponent(back)}`} variant="outline" size="sm" className="mt-3">
                    {t('nav.login')}
                  </LinkButton>
                </div>
              )}
            </div>
          </div>
        </section>
      </div>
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
