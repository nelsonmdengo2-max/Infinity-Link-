import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { ADMIN_ROLES } from "@/lib/constants";
import { uniqueProductSlug } from "@/lib/ids";

class HttpError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

function fail(e: unknown) {
  if (e instanceof HttpError) return NextResponse.json({ error: e.message }, { status: e.status });
  return NextResponse.json({ error: e instanceof Error ? e.message : "Server error" }, { status: 500 });
}

/** Legacy clients send minor units; the schema stores major-unit TZS decimals. */
function minorToMajorString(value: unknown): string {
  return new Prisma.Decimal(typeof value === "number" ? Math.round(value) : 0).div(100).toFixed(2);
}

/** GET /api/products?q=&category=&vendorProfileId=&sort=&page= — marketplace search */
export async function GET(req: NextRequest) {
  try {
    const sp = req.nextUrl.searchParams;
    const q = sp.get("q")?.trim();
    const category = sp.get("category");
    const vendorProfileId = sp.get("vendorProfileId") ?? sp.get("shopId");
    const minPrice = sp.get("minPrice");
    const maxPrice = sp.get("maxPrice");
    const sort = sp.get("sort") ?? "newest";
    const page = Math.max(1, parseInt(sp.get("page") ?? "1"));
    const perPage = 12;

    const cat = category ? await db.productCategory.findFirst({ where: { OR: [{ slug: category }, { id: category }] } }) : null;
    const where: Prisma.ProductWhereInput = {
      status: "PUBLISHED",
      ...(cat ? { OR: [{ categoryId: cat.id }, { category: { parentId: cat.id } }] } : {}),
      ...(vendorProfileId ? { vendorProfileId } : {}),
      ...(q ? { OR: [{ title: { contains: q, mode: "insensitive" } }, { description: { contains: q, mode: "insensitive" } }] } : {}),
      ...(minPrice || maxPrice
        ? {
            price: {
              ...(minPrice ? { gte: new Prisma.Decimal(parseInt(minPrice)).div(100) } : {}),
              ...(maxPrice ? { lte: new Prisma.Decimal(parseInt(maxPrice)).div(100) } : {}),
            },
          }
        : {}),
    };

    // Product no longer stores rating aggregates; featured items lead instead.
    const orderBy =
      sort === "price_asc" ? [{ price: "asc" as const }] :
      sort === "price_desc" ? [{ price: "desc" as const }] :
      sort === "rating" ? [{ featured: "desc" as const }, { createdAt: "desc" as const }] :
      [{ createdAt: "desc" as const }];

    const [items, total] = await Promise.all([
      db.product.findMany({
        where,
        orderBy,
        skip: (page - 1) * perPage,
        take: perPage,
        include: {
          vendorProfile: { select: { businessName: true, slug: true, verified: true } },
          category: true,
          images: { orderBy: { sortOrder: "asc" }, take: 1 },
          inventory: true,
        },
      }),
      db.product.count({ where }),
    ]);
    return NextResponse.json({ items, total, page, perPage });
  } catch (e) {
    return fail(e);
  }
}

/** POST /api/products — vendor creates product (goes to PENDING_REVIEW) */
export async function POST(req: NextRequest) {
  try {
    const session = await getSession();
    if (!session) throw new HttpError("Login required", 401);
    if (!session.roles.includes("VENDOR") || !session.vendorProfile) throw new HttpError("Vendor role required", 403);
    const vendor = session.vendorProfile;
    if (vendor.status !== "APPROVED") throw new HttpError("Vendor profile must be approved before publishing products", 403);

    const body = (await req.json()) as {
      name?: string;
      description?: string | null;
      categoryId?: string;
      priceMinor?: number;
      stockQty?: number;
      unit?: string | null;
      brand?: string | null;
      specs?: Record<string, string> | null;
      imageUrl?: string | null;
    };
    const name = body.name?.trim();
    if (!name || !body.categoryId || !body.priceMinor) throw new HttpError("Missing required product fields", 400);

    const cat = await db.productCategory.findUnique({ where: { id: body.categoryId } });
    if (!cat) throw new HttpError("Invalid category", 400);

    // unit/brand have no dedicated columns — they ride along in the specs JSON.
    const specs: Record<string, string> = { ...(body.specs ?? {}) };
    if (body.unit) specs.unit = body.unit;
    if (body.brand) specs.brand = body.brand;

    const product = await db.product.create({
      data: {
        vendorProfileId: vendor.id,
        categoryId: body.categoryId,
        slug: await uniqueProductSlug(name),
        title: name,
        description: body.description ?? null,
        price: minorToMajorString(body.priceMinor),
        specs: Object.keys(specs).length ? specs : Prisma.JsonNull,
        status: "PENDING_REVIEW", // admin moderation (spec §7)
        images: body.imageUrl ? { create: { url: body.imageUrl, sortOrder: 0 } } : undefined,
        inventory: { create: { quantity: Math.max(0, Math.round(body.stockQty ?? 0)) } },
      },
    });
    return NextResponse.json({ ok: true, productId: product.id });
  } catch (e) {
    return fail(e);
  }
}

/** PATCH /api/products {id, action: "archive"|"reactivate"|"price", priceMinor?, stockQty?} — vendor actions; admin moderation via {status}. */
export async function PATCH(req: NextRequest) {
  try {
    const session = await getSession();
    if (!session) throw new HttpError("Login required", 401);
    const body = (await req.json()) as { id?: string; action?: string; status?: string; priceMinor?: number; stockQty?: number };
    if (!body.id) throw new HttpError("Product id required", 400);

    const product = await db.product.findUnique({ where: { id: body.id }, include: { inventory: true } });
    if (!product) throw new HttpError("Product not found", 404);

    const isOwner = session.vendorProfile ? product.vendorProfileId === session.vendorProfile.id : false;
    const isAdmin = ADMIN_ROLES.some((role) => session.roles.includes(role));
    if (!isOwner && !isAdmin) throw new HttpError("Not allowed", 403);

    if (isAdmin && body.status) {
      const map: Record<string, string> = { PUBLISHED: "PUBLISHED", SUSPENDED: "SUSPENDED", ARCHIVED: "ARCHIVED", PENDING_REVIEW: "PENDING_REVIEW" };
      if (!map[body.status]) throw new HttpError("Invalid status", 400);
      await db.product.update({ where: { id: product.id }, data: { status: map[body.status] } });
      return NextResponse.json({ ok: true });
    }

    if (isOwner && body.action === "archive") {
      await db.product.update({ where: { id: product.id }, data: { status: "ARCHIVED" } });
    } else if (isOwner && body.action === "reactivate") {
      await db.product.update({ where: { id: product.id }, data: { status: "PENDING_REVIEW" } });
    } else if (isOwner && body.action === "price" && body.priceMinor) {
      await db.product.update({ where: { id: product.id }, data: { price: minorToMajorString(body.priceMinor) } });
      if (body.stockQty != null && product.inventory) {
        await db.inventory.update({ where: { productId: product.id }, data: { quantity: Math.max(0, Math.round(body.stockQty)) } });
      }
    } else {
      throw new HttpError("Unknown action", 400);
    }
    return NextResponse.json({ ok: true });
  } catch (e) {
    return fail(e);
  }
}
