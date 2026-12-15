import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/prisma";
import { getSession } from "@/lib/auth";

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

const cartInclude = {
  items: {
    include: {
      product: {
        include: {
          vendorProfile: true,
          images: { orderBy: { sortOrder: "asc" as const }, take: 1 },
          inventory: true,
        },
      },
    },
    orderBy: { id: "asc" as const },
  },
};

/** GET cart with product+vendor info */
export async function GET() {
  try {
    const session = await getSession();
    if (!session) throw new HttpError("Login required", 401);
    let cart = await db.cart.findUnique({ where: { userId: session.user.id }, include: cartInclude });
    if (!cart) cart = await db.cart.create({ data: { userId: session.user.id }, include: cartInclude });
    return NextResponse.json({ cart });
  } catch (e) {
    return fail(e);
  }
}

/** POST {productId, qty} — add item */
export async function POST(req: NextRequest) {
  try {
    const session = await getSession();
    if (!session) throw new HttpError("Login required", 401);
    const { productId, qty = 1 } = (await req.json()) as { productId?: string; qty?: number };
    const quantity = Math.max(1, Math.round(qty ?? 1));
    if (!productId) throw new HttpError("productId required", 400);
    const product = await db.product.findUnique({ where: { id: productId }, include: { inventory: true } });
    if (!product) throw new HttpError("Product not found", 404);
    if (product.status !== "PUBLISHED") throw new HttpError("Product is not available", 400);
    if (product.inventory && product.inventory.quantity < quantity) throw new HttpError("Insufficient stock", 400);

    const cart = await db.cart.upsert({ where: { userId: session.user.id }, create: { userId: session.user.id }, update: {} });
    const existing = await db.cartItem.findFirst({ where: { cartId: cart.id, productId } });
    if (existing) {
      await db.cartItem.update({ where: { id: existing.id }, data: { quantity: existing.quantity + quantity } });
    } else {
      await db.cartItem.create({ data: { cartId: cart.id, productId, quantity } });
    }
    return NextResponse.json({ ok: true });
  } catch (e) {
    return fail(e);
  }
}

/** PATCH {itemId, qty} */
export async function PATCH(req: NextRequest) {
  try {
    const session = await getSession();
    if (!session) throw new HttpError("Login required", 401);
    const { itemId, qty } = (await req.json()) as { itemId?: string; qty?: number };
    if (!itemId || typeof qty !== "number") throw new HttpError("itemId and qty required", 400);
    const cart = await db.cart.findUnique({ where: { userId: session.user.id } });
    if (!cart) throw new HttpError("No cart", 404);
    const item = await db.cartItem.findUnique({ where: { id: itemId } });
    if (!item || item.cartId !== cart.id) throw new HttpError("Item not in your cart", 404);
    if (qty <= 0) await db.cartItem.delete({ where: { id: itemId } });
    else await db.cartItem.update({ where: { id: itemId }, data: { quantity: Math.round(qty) } });
    return NextResponse.json({ ok: true });
  } catch (e) {
    return fail(e);
  }
}

/** DELETE ?itemId= */
export async function DELETE(req: NextRequest) {
  try {
    const session = await getSession();
    if (!session) throw new HttpError("Login required", 401);
    const itemId = req.nextUrl.searchParams.get("itemId");
    if (!itemId) throw new HttpError("itemId required", 400);
    const cart = await db.cart.findUnique({ where: { userId: session.user.id } });
    if (!cart) throw new HttpError("No cart", 404);
    await db.cartItem.deleteMany({ where: { id: itemId, cartId: cart.id } });
    return NextResponse.json({ ok: true });
  } catch (e) {
    return fail(e);
  }
}
