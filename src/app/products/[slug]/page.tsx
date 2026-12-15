import Link from 'next/link';
import { notFound } from 'next/navigation';
import { BadgeCheck, Heart, MapPin, ShoppingBag, Star } from 'lucide-react';
import { getT } from '@/lib/i18n';
import { db } from '@/lib/prisma';
import { getSession } from '@/lib/auth';
import { formatTZS } from '@/lib/money';
import { addToCartAction } from '@/lib/actions/cart';
import { toggleWishlistAction } from '@/lib/actions/wishlist';
import { ProductGallery } from '@/components/product-gallery';
import { ReviewForm } from '@/components/review-form';
import { ProductCard, type ProductCardData } from '@/components/cards';
import { StatusBadge } from '@/components/status-badge';
import { StarRating } from '@/components/star-rating';
import { EmptyState } from '@/components/empty-state';
import { Button, LinkButton } from '@/components/ui/button';
import { Badge } from '@/components/ui/form';
import { formatDate, humanizeStatus } from '@/lib/utils';

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const product = await db.product.findUnique({ where: { slug }, select: { title: true } });
  return { title: product?.title ?? 'Product' };
}

export default async function ProductDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ slug }, sp, t, session] = await Promise.all([params, searchParams, getT(), getSession()]);

  const product = await db.product.findUnique({
    where: { slug },
    include: {
      images: { orderBy: { sortOrder: 'asc' } },
      variants: true,
      inventory: true,
      category: true,
      vendorProfile: { include: { shop: true } },
    },
  });
  if (!product || (product.status !== 'PUBLISHED' && product.status !== 'OUT_OF_STOCK')) notFound();

  const [reviews, ratingAgg, related] = await Promise.all([
    db.review.findMany({ where: { targetType: 'PRODUCT', targetId: product.id }, include: { author: true }, orderBy: { createdAt: 'desc' }, take: 20 }),
    db.review.aggregate({ _avg: { rating: true }, _count: true, where: { targetType: 'PRODUCT', targetId: product.id } }),
    db.product.findMany({
      where: { categoryId: product.categoryId, status: 'PUBLISHED', id: { not: product.id } },
      take: 4,
      include: { images: { take: 1, orderBy: { sortOrder: 'asc' } }, vendorProfile: { include: { shop: true } }, inventory: true },
    }),
  ]);

  const inWishlist = session
    ? Boolean(await db.wishlistItem.findUnique({ where: { userId_productId: { userId: session.user.id, productId: product.id } } }))
    : false;
  const stock = product.inventory?.quantity ?? null;
  const inStock = stock === null ? true : stock > 0;
  const back = `/products/${product.slug}`;
  const specs = (product.specs as Record<string, string> | null) ?? null;
  const rating = ratingAgg._avg.rating ?? 0;

  const relatedCards: ProductCardData[] = related.map((p) => ({
    id: p.id,
    title: p.title,
    slug: p.slug,
    price: p.price,
    compareAtPrice: p.compareAtPrice,
    imageUrl: p.images[0]?.url ?? null,
    shopName: p.vendorProfile.shop?.name ?? p.vendorProfile.businessName,
    region: p.vendorProfile.region,
    rating: null,
    inStock: (p.inventory?.quantity ?? 1) > 0,
  }));

  const added = sp.added === '1';
  const cartError = typeof sp.cartError === 'string' ? sp.cartError : '';
  const wadded = sp.wadded === '1';

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 lg:py-10">
      <nav className="text-xs text-slate-500" aria-label="Breadcrumb">
        <Link href="/products" className="hover:text-brand">
          {t('products.title')}
        </Link>
        <span className="mx-2">/</span>
        <Link href={`/products?category=${product.category.slug}`} className="hover:text-brand">
          {product.category.name}
        </Link>
        <span className="mx-2">/</span>
        <span className="text-slate-700">{product.title}</span>
      </nav>

      {(added || wadded || cartError) && (
        <div
          className={`mt-4 rounded-lg border px-4 py-3 text-sm font-medium ${
            cartError ? 'border-rose-200 bg-rose-50 text-rose-700' : 'border-emerald-200 bg-emerald-50 text-emerald-700'
          }`}
          role="status"
        >
          {cartError === 'stock' ? 'Not enough stock available for that quantity.' : cartError ? 'This product is not available.' : added ? 'Item added to your cart.' : wadded ? 'Saved to your wishlist.' : 'Removed from your wishlist.'}
        </div>
      )}

      <div className="mt-6 grid gap-8 lg:grid-cols-2">
        <ProductGallery images={product.images.map((i) => i.url)} alt={product.title} />

        <div>
          <div className="flex flex-wrap items-center gap-2">
            {product.featured && <Badge tone="navy">Featured</Badge>}
            {product.vendorProfile.verified && (
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-teal-600">
                <BadgeCheck className="h-4 w-4" aria-hidden="true" /> Verified vendor
              </span>
            )}
          </div>
          <h1 className="mt-2 text-2xl font-bold text-navy sm:text-3xl">{product.title}</h1>

          <div className="mt-2 flex items-center gap-2 text-sm">
            <StarRating value={rating} />
            <span className="text-slate-500">
              {rating.toFixed(1)} ({ratingAgg._count} {ratingAgg._count === 1 ? 'review' : 'reviews'})
            </span>
          </div>

          <div className="mt-4 flex items-baseline gap-3">
            <p className="text-3xl font-bold text-navy">{formatTZS(product.price)}</p>
            {product.compareAtPrice && Number(product.compareAtPrice) > Number(product.price) && (
              <p className="text-base text-slate-400 line-through">{formatTZS(product.compareAtPrice)}</p>
            )}
          </div>

          <p className="mt-2 text-sm">
            <span className={inStock ? 'font-semibold text-emerald-600' : 'font-semibold text-rose-600'}>
              {inStock ? t('common.inStock') : t('common.outOfStock')}
            </span>
            {inStock && stock !== null && <span className="text-slate-500"> - {stock} available</span>}
          </p>

          {product.description && <p className="mt-4 whitespace-pre-line text-sm leading-6 text-slate-600">{product.description}</p>}

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <form action={addToCartAction} className="flex items-center gap-3">
              <input type="hidden" name="productId" value={product.id} />
              <input type="hidden" name="back" value={back} />
              <label htmlFor="quantity" className="text-sm font-medium text-slate-700">
                {t('common.quantity')}
              </label>
              <input
                id="quantity"
                name="quantity"
                type="number"
                min={1}
                max={999}
                defaultValue={1}
                disabled={!inStock}
                className="h-10 w-20 rounded-lg border border-slate-300 px-3 text-sm focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20 disabled:bg-slate-100"
              />
              <Button type="submit" variant="accent" disabled={!inStock} className="h-10">
                <ShoppingBag className="h-4 w-4" aria-hidden="true" />
                {t('common.addToCart')}
              </Button>
            </form>
            <form action={toggleWishlistAction}>
              <input type="hidden" name="productId" value={product.id} />
              <input type="hidden" name="back" value={back} />
              <Button type="submit" variant="outline" className="h-10">
                <Heart className={`h-4 w-4 ${inWishlist ? 'fill-rose-600 text-rose-600' : ''}`} aria-hidden="true" />
                {inWishlist ? 'Saved' : 'Wishlist'}
              </Button>
            </form>
          </div>

          <dl className="mt-6 grid grid-cols-2 gap-x-6 gap-y-2 border-t border-slate-100 pt-4 text-sm">
            {product.sku && (
              <>
                <dt className="text-slate-500">{t('products.sku')}</dt>
                <dd className="font-medium text-slate-800">{product.sku}</dd>
              </>
            )}
            <dt className="text-slate-500">Category</dt>
            <dd className="font-medium text-slate-800">{product.category.name}</dd>
            {product.variants.length > 0 && (
              <>
                <dt className="text-slate-500">Options</dt>
                <dd className="font-medium text-slate-800">
                  {product.variants.map((v) => [v.color, v.size].filter(Boolean).join(' / ') || 'Standard').join(', ')}
                </dd>
              </>
            )}
          </dl>

          {/* Vendor card */}
          <div className="mt-6 rounded-xl border border-slate-200 bg-slate-50 p-4">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <span className="flex h-11 w-11 items-center justify-center rounded-lg bg-navy text-sm font-bold text-white">
                  {(product.vendorProfile.shop?.name ?? product.vendorProfile.businessName).charAt(0)}
                </span>
                <div>
                  <p className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                    {product.vendorProfile.shop?.name ?? product.vendorProfile.businessName}
                    {product.vendorProfile.verified && <BadgeCheck className="h-4 w-4 text-teal-600" aria-hidden="true" />}
                  </p>
                  <p className="flex items-center gap-1 text-xs text-slate-500">
                    <MapPin className="h-3 w-3" aria-hidden="true" />
                    {product.vendorProfile.city ?? product.vendorProfile.region ?? 'Tanzania'}
                  </p>
                </div>
              </div>
              {product.vendorProfile.shop && (
                <LinkButton href={`/shop/${product.vendorProfile.shop.slug}`} variant="outline" size="sm">
                  {t('products.visitShop')}
                </LinkButton>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Specs */}
      {specs && Object.keys(specs).length > 0 && (
        <section className="mt-10">
          <h2 className="text-lg font-bold text-navy">{t('products.specs')}</h2>
          <div className="mt-4 overflow-hidden rounded-xl border border-slate-200">
            <table className="w-full text-left text-sm">
              <tbody>
                {Object.entries(specs).map(([key, value], i) => (
                  <tr key={key} className={i % 2 === 0 ? 'bg-white' : 'bg-slate-50'}>
                    <th className="w-1/3 px-4 py-2.5 font-medium text-slate-500">{key}</th>
                    <td className="px-4 py-2.5 text-slate-800">{value}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Reviews */}
      <section id="reviews" className="mt-10">
        <h2 className="text-lg font-bold text-navy">{t('products.reviews')}</h2>
        <div className="mt-4 grid gap-6 lg:grid-cols-[1fr_360px]">
          <div className="space-y-4">
            {reviews.length === 0 ? (
              <EmptyState icon={Star} title="No reviews yet" description="Be the first to review this product." />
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
                  {review.verifiedPurchase && <Badge tone="green" className="mt-2">Verified purchase</Badge>}
                </article>
              ))
            )}
          </div>
          <div>
            {session ? (
              <ReviewForm targetType="PRODUCT" targetId={product.id} back={back} />
            ) : (
              <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center">
                <p className="text-sm text-slate-600">Log in to write a review about this product.</p>
                <LinkButton href={`/login?next=${encodeURIComponent(back)}`} variant="outline" size="sm" className="mt-3">
                  {t('nav.login')}
                </LinkButton>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Related */}
      {relatedCards.length > 0 && (
        <section className="mt-12">
          <h2 className="text-lg font-bold text-navy">Related products</h2>
          <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
            {relatedCards.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
