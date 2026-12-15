import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/prisma";
import { isUuid } from "@/lib/ids";
import { getSession } from "@/lib/auth";
import { ADMIN_ROLES } from "@/lib/constants";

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

/** PATCH /api/products/{id} — vendor archive/price update; admin moderation. */
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await getSession();
    if (!session) throw new HttpError("Login required", 401);
    const { id } = await params;
    if (!isUuid(id)) throw new HttpError("Invalid product id", 400);
    const body = (await req.json()) as { action?: string; status?: string; priceMinor?: number; stockQty?: number };

    const product = await db.product.findUnique({ where: { id }, include: { inventory: true } });
    if (!product) throw new HttpError("Product not found", 404);

    const isOwner = session.vendorProfile ? product.vendorProfileId === session.vendorProfile.id : false;
    const isAdmin = ADMIN_ROLES.some((role) => session.roles.includes(role));
    if (!isOwner && !isAdmin) throw new HttpError("Not allowed", 403);

    if (isAdmin && body.status) {
      const map: Record<string, string> = { PUBLISHED: "PUBLISHED", SUSPENDED: "SUSPENDED", ARCHIVED: "ARCHIVED", PENDING_REVIEW: "PENDING_REVIEW" };
      if (!map[body.status]) throw new HttpError("Invalid status", 400);
      await db.product.update({ where: { id }, data: { status: map[body.status] } });
      return NextResponse.json({ ok: true });
    }

    if (isOwner && body.action === "archive") {
      await db.product.update({ where: { id }, data: { status: "ARCHIVED" } });
    } else if (isOwner && body.action === "reactivate") {
      await db.product.update({ where: { id }, data: { status: "PENDING_REVIEW" } });
    } else if (isOwner && body.action === "price" && body.priceMinor) {
      await db.product.update({ where: { id }, data: { price: minorToMajorString(body.priceMinor) } });
      if (body.stockQty != null && product.inventory) {
        await db.inventory.update({ where: { productId: id }, data: { quantity: Math.max(0, Math.round(body.stockQty)) } });
      }
    } else {
      throw new HttpError("Unknown action", 400);
    }
    return NextResponse.json({ ok: true });
  } catch (e) {
    return fail(e);
  }
}
