import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { formatMoney } from "@/lib/constants";
import { moneyNum } from "@/lib/money";
import { Stars, StatusBadge } from "@/components/ui";
import { BadgeCheck } from "lucide-react";
import { AddToCartButtons, ContactVendorButton } from "./actions";
import { getSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function ProductPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const product = await db.product.findUnique({
    where: { slug },
    include: {
      vendorProfile: { include: { shop: true } },
      category: true,
      images: { orderBy: { sortOrder: "asc" } },
      variants: true,
      inventory: true,
    },
  });
  if (!product) notFound();
  const user = await getSession();
  const [related, reviews, reviewAgg] = await Promise.all([
    db.product.findMany({
      where: { categoryId: product.categoryId, status: "PUBLISHED", id: { not: product.id } },
      include: { images: { take: 1, orderBy: { sortOrder: "asc" } } },
      take: 4,
    }),
    db.review.findMany({
      where: { targetType: "PRODUCT", targetId: product.id },
      include: { author: { select: { name: true } } },
      orderBy: { createdAt: "desc" },
      take: 6,
    }),
    db.review.aggregate({ _avg: { rating: true }, _count: true, where: { targetType: "PRODUCT", targetId: product.id } }),
  ]);

  const specs = product.specs && typeof product.specs === "object" && !Array.isArray(product.specs)
    ? Object.fromEntries(Object.entries(product.specs as Record<string, unknown>).filter(([, v]) => typeof v === "string")) as Record<string, string>
    : null;
  const colors = [...new Set(product.variants.map((v) => v.color).filter((c): c is string => c !== null))];
  const sizes = [...new Set(product.variants.map((v) => v.size).filter((s): s is string => s !== null))];
  const img = product.images[0]?.url ?? "/img/placeholder.svg";
  const inStock = product.inventory ? product.inventory.quantity > 0 : true;
  const ratingAvg = reviewAgg._avg.rating;
  const ratingCount = reviewAgg._count;
  const shop = product.vendorProfile.shop;

  return (
    <div className="container-il py-6">
      <nav className="text-sm text-slate-500 mb-3 flex items-center gap-1.5 flex-wrap">
        <Link href="/shop" className="hover:text-brand-600">Marketplace</Link> /
        <Link href={`/shop?category=${product.category.slug}`} className="hover:text-brand-600">{product.category.name}</Link> /
        <span className="text-navy-900 font-medium">{product.title}</span>
      </nav>

      <div className="lg:grid lg:grid-cols-2 lg:gap-8">
        {/* gallery */}
        <div>
          <div className="card-il overflow-hidden aspect-square bg-brand-50">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={img} alt={product.title} className="w-full h-full object-cover" />
          </div>
          {product.images.length > 1 && (
            <div className="flex gap-2 mt-2 overflow-x-auto">
              {product.images.map((im) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img key={im.id} src={im.url} alt={im.alt ?? product.title} className="w-16 h-16 rounded-lg object-cover border border-slate-200" />
              ))}
            </div>
          )}
        </div>

        {/* info */}
        <div className="mt-4 lg:mt-0">
          <div className="flex items-center gap-2 flex-wrap">
            <StatusBadge status={product.status} />
          </div>
          <h1 className="mt-2 text-2xl font-bold text-navy-900">{product.title}</h1>
          {ratingCount > 0 && (
            <div className="mt-1 flex items-center gap-2 text-sm">
              <Stars value={ratingAvg ?? 0} /> <span className="text-slate-500">{ratingCount} reviews</span>
            </div>
          )}
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-extrabold text-brand-600">{formatMoney(product.price)}</span>
            {product.compareAtPrice && moneyNum(product.compareAtPrice) > moneyNum(product.price) && (
              <span className="text-lg text-slate-400 line-through">{formatMoney(product.compareAtPrice)}</span>
            )}
          </div>
          <div className={`mt-2 text-sm font-semibold ${inStock ? "text-teal-600" : "text-red-600"}`}>
            {inStock ? `In stock${product.inventory ? ` (${product.inventory.quantity} available)` : ""}` : "Out of stock"}
          </div>

          {colors.length > 0 && (
            <div className="mt-3">
              <div className="text-sm font-medium text-slate-700">Colors</div>
              <div className="flex gap-2 mt-1">{colors.map((c) => <span key={c} className="chip-il bg-slate-100 text-slate-700">{c}</span>)}</div>
            </div>
          )}
          {sizes.length > 0 && (
            <div className="mt-3">
              <div className="text-sm font-medium text-slate-700">Sizes</div>
              <div className="flex gap-2 mt-1 flex-wrap">{sizes.map((s) => <span key={s} className="chip-il bg-slate-100 text-slate-700">{s}</span>)}</div>
            </div>
          )}

          {product.description && <p className="mt-4 text-sm text-slate-600 whitespace-pre-line leading-relaxed">{product.description}</p>}

          {specs && Object.keys(specs).length > 0 && (
            <div className="mt-4">
              <div className="text-sm font-bold text-navy-900 mb-2">Technical specifications</div>
              <div className="card-il divide-y divide-slate-100 text-sm">
                {Object.entries(specs).map(([k, v]) => (
                  <div key={k} className="flex justify-between px-3 py-2"><span className="text-slate-500">{k}</span><span className="font-medium text-navy-900">{v}</span></div>
                ))}
              </div>
            </div>
          )}

          {/* shop box */}
          <div className="card-il p-3 mt-4 flex items-center justify-between gap-3">
            <div>
              <Link href={shop ? `/shop/${shop.slug}` : "/shop"} className="font-semibold text-navy-900 hover:text-brand-600 inline-flex items-center gap-1">
                {shop?.name ?? product.vendorProfile.businessName} {product.vendorProfile.verified && <BadgeCheck size={15} className="text-teal-500" />}
              </Link>
              <div className="text-xs text-slate-500">
                {shop?.deliveryMethods.includes("VENDOR_MANAGED") ? "Vendor-managed delivery" : "Platform-managed delivery"}
              </div>
            </div>
            <ContactVendorButton vendorUserId={product.vendorProfile.userId} productName={product.title} loggedIn={!!user} />
          </div>

          {/* actions */}
          <AddToCartButtons productId={product.id} slug={product.slug} inStock={inStock} loggedIn={!!user} />
        </div>
      </div>

      {/* reviews */}
      <section className="mt-10">
        <h2 className="text-lg font-bold text-navy-900 mb-3">Reviews</h2>
        {reviews.length === 0 ? (
          <div className="card-il p-6 text-center text-slate-500 text-sm">No reviews yet. Verified buyers can review after delivery.</div>
        ) : (
          <div className="grid md:grid-cols-2 gap-3">
            {reviews.map((r) => (
              <div key={r.id} className="card-il p-4">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-sm text-navy-900">{r.author.name}</span>
                  <Stars value={r.rating} />
                </div>
                {r.comment && <p className="text-sm text-slate-600 mt-1">{r.comment}</p>}
                {r.verifiedPurchase && <span className="chip-il bg-teal-100 text-teal-600 mt-2">Verified purchase</span>}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* related */}
      {related.length > 0 && (
        <section className="mt-8">
          <h2 className="text-lg font-bold text-navy-900 mb-3">Related products</h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
            {related.map((p) => (
              <Link key={p.id} href={`/product/${p.slug}`} className="card-il overflow-hidden hover:shadow-md">
                <div className="aspect-square bg-brand-50">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={p.images[0]?.url ?? "/img/placeholder.svg"} alt={p.title} className="w-full h-full object-cover" />
                </div>
                <div className="p-2.5">
                  <div className="text-sm font-semibold text-navy-900 line-clamp-1">{p.title}</div>
                  <div className="text-sm font-bold text-brand-600">{formatMoney(p.price)}</div>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
