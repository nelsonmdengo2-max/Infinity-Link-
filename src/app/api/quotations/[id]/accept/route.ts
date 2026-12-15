import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { nextBookingNumber, isUuid } from "@/lib/ids";
import { resolveCommissionRate } from "@/lib/ledger";
import { notifyUser } from "@/lib/notify";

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

/**
 * POST /api/quotations/{id}/accept — customer accepts one quotation.
 * Only one accepted quotation at a time (spec §10): creates the booking in
 * PAYMENT_PENDING; other quotations for the request are marked REJECTED.
 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await getSession();
    if (!session) throw new HttpError("Login required", 401);
    const { id } = await params;
    if (!isUuid(id)) throw new HttpError("Invalid quotation id", 400);
    const quotation = await db.quotation.findUnique({
      where: { id },
      include: { projectRequest: true, professionalProfile: true },
    });
    if (!quotation) throw new HttpError("Quotation not found", 404);
    if (quotation.projectRequest.customerId !== session.user.id) throw new HttpError("Only the requester can accept", 403);
    if (quotation.status !== "SENT") throw new HttpError("Quotation is no longer available", 400);
    if (["AWARDED", "CANCELLED"].includes(quotation.projectRequest.status)) throw new HttpError("Request is closed", 400);

    const alreadyAccepted = await db.booking.findFirst({
      where: { projectId: quotation.projectRequestId, status: { notIn: ["CANCELLED"] } },
    });
    if (alreadyAccepted) throw new HttpError("A quotation for this request was already accepted", 409);

    const commissionRate = await resolveCommissionRate("SERVICE", { professionalProfileId: quotation.professionalProfileId });

    const booking = await db.$transaction(async (tx) => {
      await tx.quotation.update({ where: { id }, data: { status: "ACCEPTED" } });
      await tx.quotation.updateMany({
        where: { projectRequestId: quotation.projectRequestId, id: { not: id } },
        data: { status: "REJECTED" },
      });
      await tx.projectRequest.update({ where: { id: quotation.projectRequestId }, data: { status: "AWARDED" } });
      return tx.booking.create({
        data: {
          bookingNumber: await nextBookingNumber(),
          mode: "QUOTATION_AWARD",
          customerId: session.user.id,
          professionalProfileId: quotation.professionalProfileId,
          projectId: quotation.projectRequestId,
          agreedAmount: quotation.amount,
          commissionRate,
          status: "PAYMENT_PENDING",
          notes: quotation.message ?? quotation.projectRequest.description,
        },
      });
    });

    await notifyUser({
      userId: quotation.professionalProfile.userId,
      type: "BOOKING",
      title: "Quotation accepted",
      body: `Your quotation for "${quotation.projectRequest.title}" was accepted. Await payment.`,
      link: "/pro/jobs",
    });
    await notifyUser({
      userId: session.user.id,
      type: "BOOKING",
      title: "Quotation accepted",
      body: `Booking ${booking.bookingNumber} was created. Complete payment to confirm it.`,
      link: "/account",
    });
    return NextResponse.json({ ok: true, bookingId: booking.id, reference: booking.bookingNumber });
  } catch (e) {
    return fail(e);
  }
}
