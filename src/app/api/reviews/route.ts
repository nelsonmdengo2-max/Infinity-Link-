import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { REVIEW_TARGETS } from "@/lib/constants";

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

/** Rating average rounded to 2 decimals for Decimal(3,2) columns. */
async function averageRating(where: Prisma.ReviewWhereInput): Promise<number> {
  const agg = await db.review.aggregate({ where, _avg: { rating: true } });
  const avg = agg._avg.rating ?? 0;
  return Math.round(avg * 100) / 100;
}

/**
 * POST {targetType, targetId, rating, title?, comment?}
 * Verified reviews only (spec §18): the author must have a delivered/completed
 * order containing the product, or a confirmed booking with the professional.
 */
export async function POST(req: NextRequest) {
  try {
    const session = await getSession();
    if (!session) throw new HttpError("Login required", 401);
    const body = (await req.json()) as { targetType?: string; targetId?: string; rating?: number; title?: string; comment?: string; orderRef?: string };
    const targetType = body.targetType ?? "";
    const targetId = body.targetId ?? "";
    const rating = body.rating ?? 0;
    if (!(REVIEW_TARGETS as readonly string[]).includes(targetType)) throw new HttpError("Invalid targetType", 400);
    if (!targetId) throw new HttpError("targetId required", 400);
    if (!rating || rating < 1 || rating > 5) throw new HttpError("Rating must be 1-5", 400);
    // `title` has no column — it is folded into the comment.
    const comment = [body.title?.trim(), body.comment?.trim()].filter(Boolean).join(" — ") || null;

    let isVerified = false;
    let professionalProfileId: string | null = null;

    if (targetType === "PRODUCT") {
      const p = await db.product.findUnique({
        where: { id: targetId },
        include: { orderItems: { include: { vendorOrder: { include: { order: { select: { userId: true, status: true } } } } } } },
      });
      if (!p) throw new HttpError("Product not found", 404);
      isVerified = p.orderItems.some(
        (oi) =>
          oi.vendorOrder.order.userId === session.user.id &&
          (oi.vendorOrder.status === "DELIVERED" || oi.vendorOrder.order.status === "COMPLETED"),
      );
    } else if (targetType === "SHOP") {
      const s = await db.shop.findUnique({
        where: { id: targetId },
        include: { vendorProfile: { include: { vendorOrders: { include: { order: { select: { userId: true, status: true } } } } } } },
      });
      if (!s) throw new HttpError("Shop not found", 404);
      isVerified = s.vendorProfile.vendorOrders.some(
        (vo) => vo.order.userId === session.user.id && (vo.status === "DELIVERED" || vo.order.status === "COMPLETED"),
      );
    } else {
      professionalProfileId = targetId;
      const pp = await db.professionalProfile.findUnique({ where: { id: targetId }, include: { bookings: { select: { customerId: true, status: true } } } });
      if (!pp) throw new HttpError("Professional not found", 404);
      isVerified = pp.bookings.some(
        (b) => b.customerId === session.user.id && ["COMPLETED", "CUSTOMER_CONFIRMED"].includes(b.status),
      );
    }

    const review = await db.review.create({
      data: {
        authorId: session.user.id,
        targetType,
        targetId,
        rating,
        comment,
        verifiedPurchase: isVerified,
      },
    });

    // Recompute stored aggregates where the schema keeps them.
    if (targetType === "SHOP") {
      await db.shop.update({ where: { id: targetId }, data: { rating: await averageRating({ targetType: "SHOP", targetId }) } });
    }
    if (professionalProfileId) {
      await db.professionalProfile.update({
        where: { id: professionalProfileId },
        data: { rating: await averageRating({ targetType: "PROFESSIONAL", targetId: professionalProfileId }) },
      });
    }
    return NextResponse.json({ ok: true, reviewId: review.id, verified: isVerified });
  } catch (e) {
    return fail(e);
  }
}
