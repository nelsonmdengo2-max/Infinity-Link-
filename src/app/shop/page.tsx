import Link from "next/link";
import { db } from "@/lib/db";
import { ProductCard, type ProductCardData } from "@/components/cards";
import { EmptyState } from "@/components/ui";
import { Search } from "lucide-react";

export const dynamic = "force-dynamic";
export const metadata = { title: "Marketplace" };

type SP = { q?: string; category?: string; min?: string; max?: string; sort?: string; page?: string };

export default async function ShopPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const page = Math.max(1, parseInt(sp.page ?? "1"));
  const perPage = 12;

  const cat = sp.category ? await db.productCategory.findFirst({ where: { slug: sp.category } }) : null;
  const minPrice = sp.min ? parseFloat(sp.min) : undefined;
  const maxPrice = sp.max ? parseFloat(sp.max) : undefined;
  const where = {
    status: "PUBLISHED" as const,
    AND: [
      ...(cat ? [{ OR: [{ categoryId: cat.id }, { category: { parentId: cat.id } }] }] : []),
      ...(sp.q ? [{ OR: [{ title: { contains: sp.q, mode: "insensitive" as const } }, { description: { contains: sp.q, mode: "insensitive" as const } }] }] : []),
      ...(minPrice !== undefined || maxPrice !== undefined ? [{ price: { gte: minPrice, lte: maxPrice } }] : []),
    ],
  };

  const orderBy =
    sp.sort === "price_asc" ? { price: "asc" as const } :
    sp.sort === "price_desc" ? { price: "desc" as const } :
    sp.sort === "rating" ? { reviews: { _count: "desc" as const } } :
    { createdAt: "desc" as const };

  const [items, total, topCats] = await Promise.all([
    db.product.findMany({
      where, orderBy, skip: (page - 1) * perPage, take: perPage,
      include: {
        vendorProfile: { select: { businessName: true, region: true } },
        images: { orderBy: { sortOrder: "asc" }, take: 1 },
        inventory: true,
      },
    }),
    db.product.count({ where }),
    db.productCategory.findMany({ orderBy: { name: "asc" }, include: { _count: { select: { products: { where: { status: "PUBLISHED" } } } } } }),
  ]);
  const pages = Math.max(1, Math.ceil(total / perPage));

  const productRatings = await db.review.groupBy({
    by: ["targetId"],
    where: { targetType: "PRODUCT", targetId: { in: items.map((p) => p.id) } },
    _avg: { rating: true },
  });
  const ratingMap = new Map(productRatings.map((r) => [r.targetId, r._avg.rating]));

  const cards: ProductCardData[] = items.map((p) => ({
    id: p.id,
    title: p.title,
    slug: p.slug,
    price: p.price,
    compareAtPrice: p.compareAtPrice,
    imageUrl: p.images[0]?.url ?? null,
    shopName: p.vendorProfile.businessName,
    region: p.vendorProfile.region,
    rating: ratingMap.get(p.id) ?? null,
    inStock: (p.inventory?.quantity ?? 1) > 0,
    featured: p.featured,
  }));

  const qs = (patch: Partial<SP>) => {
    const merged = { ...sp, ...patch };
    return "/shop?" + Object.entries(merged).filter(([, v]) => v).map(([k, v]) => `${k}=${encodeURIComponent(v!)}`).join("&");
  };

  return (
    <div className="container-il py-6">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div>
          <h1 className="text-xl font-bold text-navy-900">Marketplace</h1>
          <p className="text-sm text-slate-500">{total} products from verified vendors • Tanzania</p>
        </div>
        <form action="/shop" className="flex">
          <input name="q" defaultValue={sp.q ?? ""} placeholder="Search products..." className="input-il rounded-r-none" />
          <button className="btn-il btn-primary rounded-l-none px-3"><Search size={16} /></button>
        </form>
      </div>

      <div className="lg:grid lg:grid-cols-[220px_1fr] lg:gap-6">
        <aside className="mb-4 lg:mb-0">
          <div className="card-il p-4">
            <div className="font-semibold text-navy-900 text-sm mb-2">Categories</div>
            <div className="flex flex-wrap gap-1.5 lg:flex-col lg:gap-1">
              <Link href={qs({ category: undefined, page: undefined })} className={`chip-il border ${!sp.category ? "bg-navy-900 text-white border-navy-900" : "bg-white border-slate-300 text-slate-600"}`}>All</Link>
              {topCats.map((c) => (
                <Link key={c.id} href={qs({ category: c.slug, page: undefined })}
                  className={`chip-il border justify-between ${sp.category === c.slug ? "bg-navy-900 text-white border-navy-900" : "bg-white border-slate-300 text-slate-600"}`}>
                  {c.name} <span className="text-[10px] opacity-70">{c._count.products}</span>
                </Link>
              ))}
            </div>
          </div>
          <div className="card-il p-4 mt-3">
            <div className="font-semibold text-navy-900 text-sm mb-2">Price (TZS)</div>
            <form action="/shop" className="flex gap-2 items-center">
              {sp.category && <input type="hidden" name="category" value={sp.category} />}
              {sp.q && <input type="hidden" name="q" value={sp.q} />}
              <input name="min" defaultValue={sp.min} placeholder="Min" className="input-il" />
              <span className="text-slate-400">–</span>
              <input name="max" defaultValue={sp.max} placeholder="Max" className="input-il" />
              <button className="btn-il btn-outline px-3">Go</button>
            </form>
          </div>
        </aside>

        <main>
          <div className="flex items-center justify-between mb-3">
            <span className="text-sm text-slate-500">Page {page} of {pages}</span>
            <div className="flex gap-1.5">
              {[
                { k: "newest", l: "Newest" }, { k: "price_asc", l: "Price ↑" }, { k: "price_desc", l: "Price ↓" }, { k: "rating", l: "Top rated" },
              ].map((s) => (
                <Link key={s.k} href={qs({ sort: s.k, page: undefined })} className={`chip-il border ${sp.sort === s.k || (!sp.sort && s.k === "newest") ? "bg-navy-900 text-white border-navy-900" : "bg-white border-slate-300 text-slate-600"}`}>{s.l}</Link>
              ))}
            </div>
          </div>
          {items.length === 0 ? (
            <EmptyState title="No products found" hint="Try different filters or search terms." />
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
              {cards.map((p) => <ProductCard key={p.id} product={p} />)}
            </div>
          )}
          {pages > 1 && (
            <div className="flex justify-center gap-1.5 mt-6">
              {Array.from({ length: pages }, (_, i) => i + 1).map((n) => (
                <Link key={n} href={qs({ page: String(n) })} className={`w-8 h-8 flex items-center justify-center rounded-lg text-sm font-semibold ${n === page ? "bg-navy-900 text-white" : "bg-white border border-slate-300 text-slate-600"}`}>{n}</Link>
              ))}
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
