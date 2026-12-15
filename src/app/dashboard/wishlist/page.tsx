import { Heart } from 'lucide-react';
import { db } from '@/lib/prisma';
import { getSession } from '@/lib/auth';
import { toggleWishlistAction } from '@/lib/actions/wishlist';
import { ProductCard, type ProductCardData } from '@/components/cards';
import { EmptyState } from '@/components/empty-state';
import { LinkButton } from '@/components/ui/button';

export const metadata = { title: 'Wishlist' };

export default async function DashboardWishlistPage() {
  const session = await getSession();
  if (!session) return null;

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
  const ratingMap = new Map(ratings.map((r) => [r.targetId, r._avg.rating]));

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

  if (cards.length === 0) {
    return (
      <EmptyState
        icon={Heart}
        title="Your wishlist is empty"
        description="Tap the heart on any product to save it here for later."
        action={
          <LinkButton href="/products" variant="accent">
            Browse products
          </LinkButton>
        }
      />
    );
  }

  return (
    <div className="space-y-4">
      <p className="text-sm text-slate-500">{items.length} {items.length === 1 ? 'item' : 'items'} saved</p>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {cards.map((card) => (
          <div key={card.id} className="relative">
            <ProductCard product={card} />
            <form action={toggleWishlistAction} className="absolute right-2 top-2">
              <input type="hidden" name="productId" value={card.id} />
              <input type="hidden" name="back" value="/dashboard/wishlist" />
              <button type="submit" className="rounded-lg bg-white/90 px-2 py-1 text-xs font-semibold text-slate-700 shadow-sm hover:bg-white" aria-label="Remove from wishlist">
                Remove
              </button>
            </form>
          </div>
        ))}
      </div>
    </div>
  );
}
