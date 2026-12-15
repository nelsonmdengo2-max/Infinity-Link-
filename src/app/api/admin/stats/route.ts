import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { ADMIN_ROLES } from "@/lib/constants";
import { moneyNum } from "@/lib/money";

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

/** GET admin overview KPIs (spec §19). Distinguishes GTV vs net revenue. */
export async function GET() {
  try {
    const session = await getSession();
    if (!session || !ADMIN_ROLES.some((role) => session.roles.includes(role))) throw new HttpError("Admin access required", 403);

    const [
      customers, vendors, pendingVendors, pros, pendingPros,
      products, orders, bookings,
      gtvAgg, commissionAgg, refundsAgg, payoutsAgg,
      pendingPaymentsAgg,
    ] = await Promise.all([
      db.user.count(),
      db.vendorProfile.count({ where: { status: "APPROVED" } }),
      db.vendorProfile.count({ where: { status: "PENDING_APPROVAL" } }),
      db.professionalProfile.count({ where: { status: "APPROVED" } }),
      db.professionalProfile.count({ where: { status: "PENDING_APPROVAL" } }),
      db.product.count({ where: { status: "PUBLISHED" } }),
      db.order.count({ where: { status: { notIn: ["PENDING_PAYMENT", "CANCELLED"] } } }),
      db.booking.count({ where: { status: { notIn: ["PENDING", "CANCELLED", "PAYMENT_PENDING"] } } }),
      db.payment.aggregate({ where: { status: "CONFIRMED" }, _sum: { amount: true } }),
      db.commissionSnapshot.aggregate({ _sum: { commissionAmount: true } }),
      db.refund.aggregate({ where: { status: "PROCESSED" }, _sum: { amount: true } }),
      db.payout.aggregate({ where: { status: "PAID" }, _sum: { amount: true } }),
      db.order.aggregate({ where: { status: "PENDING_PAYMENT" }, _sum: { total: true } }),
    ]);

    const gtv = gtvAgg._sum.amount ?? new Prisma.Decimal(0);
    const commission = commissionAgg._sum.commissionAmount ?? new Prisma.Decimal(0);

    // daily performance last 14 days
    const since = new Date(Date.now() - 14 * 86400_000);
    const daily = await db.payment.groupBy({
      by: ["paidAt"],
      where: { status: "CONFIRMED", paidAt: { gte: since } },
      _sum: { amount: true },
    });

    return NextResponse.json({
      users: { customers, vendors, pendingVendors, pros, pendingPros },
      catalog: { products },
      commerce: { orders, bookings, pendingPaymentsMinor: moneyNum(pendingPaymentsAgg._sum.total) },
      finance: {
        gtvMinor: moneyNum(gtv),
        commissionMinor: moneyNum(commission),
        netRevenueMinor: moneyNum(commission),
        // Snapshots are only created when a payment settles — nothing stays pending.
        pendingCommissionMinor: 0,
        refundsMinor: moneyNum(refundsAgg._sum.amount),
        payoutsMinor: moneyNum(payoutsAgg._sum.amount),
      },
      daily,
    });
  } catch (e) {
    return fail(e);
  }
}
