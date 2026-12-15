import Link from 'next/link';
import { Heart } from 'lucide-react';
import { getT } from '@/lib/i18n';
import { db } from '@/lib/prisma';
import { getSession } from '@/lib/auth';
import { toggleWishlistAction } from '@/lib/actions/wishlist';
import { ProductCard, type ProductCardData } from '@/components/cards';
import { EmptyState } from '@/components/empty-state';
import { Button, LinkButton } from '@/components/ui/button';
import { PageSkeleton } from '@/components/page-skeleton';

export const metadata = { title: 'Wishlist' };

export default async function WishlistPage() {
  const [t, session] = await Promise.all([getT(), getSession()]);

  if (!session) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16">
        <EmptyState
          icon={Heart}
          title="Your wishlist lives in your account"
          description="Log in to save products and find them here later."
          action={
            <LinkButton href="/login?next=%2Fwishlist" variant="accent">
              {t('nav.login')}
            </LinkButton>
          }
        />
      </div>
    );
  }

  const items = await db.wishlistItem.findMany({
    where: { userId: session.user.id },
    orderBy: { createdAt: 'desc' },
    include: {
      product: {
        include: {
          images: { orderBy: { sortOrder: 'asc' }, take: 1 },
          vendorProfile: { include: { shop: true } },
          inventory: true,
        },
      },
    },
  });

  const productIds = items.map((i) => i.productId);
  const ratings = productIds.length
    ? await db.review.groupBy({ by: ['targetId'], where: { targetType: 'PRODUCT', targetId: { in: productIds } }, _avg: { rating: true } })
    : [];
  const ratingMap = new Map(ratings.map((r) => [r.targetId, r._avg.rating ?? 0]));

  const cards: ProductCardData[] = items.map((item) => ({
    id: item.product.id,
    title: item.product.title,
    slug: item.product.slug,
    price: item.product.price,
    compareAtPrice: item.product.compareAtPrice,
    imageUrl: item.product.images[0]?.url ?? null,
    shopName: item.product.vendorProfile.shop?.name ?? item.product.vendorProfile.businessName,
    region: item.product.vendorProfile.region,
    rating: ratingMap.get(item.product.id) ?? null,
    inStock: (item.product.inventory?.quantity ?? 1) > 0,
    featured: item.product.featured,
  }));

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 lg:py-14">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-navy sm:text-3xl">{t('dash.wishlist')}</h1>
        <span className="text-sm text-slate-500">
          {items.length} {items.length === 1 ? 'item' : 'items'}
        </span>
      </div>

      {cards.length === 0 ? (
        <div className="mt-10">
          <EmptyState
            icon={Heart}
            title="Your wishlist is empty"
            description="Tap the heart on any product to save it for later."
            action={
              <LinkButton href="/products" variant="accent">
                Browse products
              </LinkButton>
            }
          />
        </div>
      ) : (
        <div className="mt-8 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {cards.map((card) => (
            <div key={card.id} className="flex flex-col gap-2">
              <ProductCard product={card} />
              <form action={toggleWishlistAction}>
                <input type="hidden" name="productId" value={card.id} />
                <input type="hidden" name="back" value="/wishlist" />
                <Button type="submit" variant="outline" size="sm" className="w-full !text-rose-600 hover:!border-rose-400">
                  Remove from wishlist
                </Button>
              </form>
            </div>
          ))}
        </div>
      )}

      <p className="mt-8 text-center text-xs text-slate-400">
        Prices update automatically — items stay in your wishlist until you remove them.{' '}
        <Link href="/products" className="font-semibold text-brand hover:underline">
          Continue shopping
        </Link>
      </p>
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
