import Link from 'next/link';
import { formatTZS, moneyNum, type MoneyInput } from '@/lib/money';
import { StarRating } from '@/components/star-rating';
import { Badge } from '@/components/ui/form';

export type ProductCardData = {
  id: string;
  title: string;
  slug: string;
  price: MoneyInput;
  compareAtPrice?: MoneyInput;
  imageUrl: string | null;
  shopName: string | null;
  region: string | null;
  rating: number | null;
  inStock: boolean;
  featured?: boolean;
};

export function ProductCard({ product }: { product: ProductCardData }) {
  const hasDiscount = product.compareAtPrice && moneyNum(product.compareAtPrice) > moneyNum(product.price);
  return (
    <Link
      href={`/products/${product.slug}`}
      className="group flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm transition-shadow hover:shadow-md"
    >
      <div className="relative aspect-[4/3] overflow-hidden bg-slate-100">
        {product.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={product.imageUrl} alt={product.title} className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105" />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-4xl font-bold text-slate-300">IL</div>
        )}
        {hasDiscount && (
          <span className="absolute left-2 top-2 rounded-md bg-rose-600 px-2 py-0.5 text-[10px] font-bold text-white">SALE</span>
        )}
        {product.featured && (
          <span className="absolute right-2 top-2 rounded-md bg-navy px-2 py-0.5 text-[10px] font-bold text-white">FEATURED</span>
        )}
        {!product.inStock && (
          <span className="absolute inset-x-0 bottom-0 bg-slate-900/80 py-1.5 text-center text-xs font-semibold text-white">Out of Stock</span>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-1.5 p-4">
        <h3 className="line-clamp-2 text-sm font-semibold text-slate-900 group-hover:text-brand">{product.title}</h3>
        <div className="mt-auto">
          <p className="text-base font-bold text-navy">
            {formatTZS(product.price)}
            {hasDiscount && <span className="ml-2 text-xs font-normal text-slate-400 line-through">{formatTZS(product.compareAtPrice)}</span>}
          </p>
          <p className="mt-0.5 truncate text-xs text-slate-500">{product.shopName ?? 'INFINITY LINK'}</p>
          <div className="mt-1.5 flex items-center justify-between">
            {product.rating !== null ? <StarRating value={product.rating} /> : <span className="text-xs text-slate-400">No reviews</span>}
            {product.region && <span className="text-xs text-slate-400">{product.region}</span>}
          </div>
        </div>
      </div>
    </Link>
  );
}

export function ShopCard({
  shop,
}: {
  shop: { name: string; slug: string; logoUrl: string | null; region: string | null; city: string | null; verified: boolean; rating: MoneyInput; productCount: number };
}) {
  return (
    <Link href={`/shop/${shop.slug}`} className="group rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition-shadow hover:shadow-md">
      <div className="flex items-center gap-4">
        <span className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
          {shop.logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={shop.logoUrl} alt={shop.name} className="h-full w-full object-cover" />
          ) : (
            <span className="text-lg font-bold text-slate-400">{shop.name.charAt(0)}</span>
          )}
        </span>
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h3 className="truncate text-sm font-semibold text-slate-900 group-hover:text-brand">{shop.name}</h3>
            {shop.verified && <Badge tone="teal">Verified</Badge>}
          </div>
          <p className="mt-0.5 text-xs text-slate-500">
            {shop.city ?? shop.region ?? 'Tanzania'} - {shop.productCount} products
          </p>
          <div className="mt-1 flex items-center gap-2">
            <StarRating value={moneyNum(shop.rating)} size={12} />
            <span className="text-xs text-slate-500">{moneyNum(shop.rating).toFixed(1)}</span>
          </div>
        </div>
      </div>
    </Link>
  );
}

export function ProCard({
  pro,
}: {
  pro: { displayName: string; slug: string; avatarUrl: string | null; headline: string | null; city: string | null; region: string | null; verified: boolean; rating: MoneyInput; experienceYears: number; hourlyRateFrom: MoneyInput | null };
}) {
  return (
    <Link href={`/pro/${pro.slug}`} className="group rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition-shadow hover:shadow-md">
      <div className="flex items-start gap-4">
        <span className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-full border border-slate-200 bg-slate-100">
          {pro.avatarUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={pro.avatarUrl} alt={pro.displayName} className="h-full w-full object-cover" />
          ) : (
            <span className="text-lg font-bold text-slate-400">{pro.displayName.charAt(0)}</span>
          )}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="truncate text-sm font-semibold text-slate-900 group-hover:text-brand">{pro.displayName}</h3>
            {pro.verified && <Badge tone="teal">Verified</Badge>}
          </div>
          <p className="mt-0.5 line-clamp-1 text-xs text-slate-500">{pro.headline ?? 'Professional'}</p>
          <div className="mt-1.5 flex items-center gap-2">
            <StarRating value={moneyNum(pro.rating)} size={12} />
            <span className="text-xs text-slate-500">{moneyNum(pro.rating).toFixed(1)}</span>
          </div>
          <div className="mt-2 flex items-center justify-between text-xs">
            <span className="text-slate-500">
              {pro.city ?? pro.region ?? 'Tanzania'} - {pro.experienceYears} yrs
            </span>
            {pro.hourlyRateFrom && <span className="font-semibold text-navy">From {formatTZS(pro.hourlyRateFrom)}</span>}
          </div>
        </div>
      </div>
    </Link>
  );
}
