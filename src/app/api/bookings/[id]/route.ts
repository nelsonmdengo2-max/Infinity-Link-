import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { createBookingPaymentIntent } from "@/lib/payments/settle";
import { isUuid } from "@/lib/ids";
import { notifyUser } from "@/lib/notify";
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

/**
 * PATCH /api/bookings/{id}  {action}
 * Actions: confirm | reject (professional), start | complete (professional),
 * pay (customer → creates intent), confirm_done (customer), cancel, dispute.
 * Status machine per spec §10.
 */
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await getSession();
    if (!session) throw new HttpError("Login required", 401);
    const { id } = await params;
    if (!isUuid(id)) throw new HttpError("Invalid booking id", 400);
    const body = (await req.json()) as { action?: string; note?: string; providerCode?: string; scheduledAt?: string | null };
    const action = body.action ?? "";
    const booking = await db.booking.findUnique({
      where: { id },
      include: { professional: { select: { id: true, userId: true } } },
    });
    if (!booking) throw new HttpError("Booking not found", 404);

    const isCustomer = booking.customerId === session.user.id;
    const isPro = booking.professional.userId === session.user.id;
    if (!isCustomer && !isPro) throw new HttpError("Not a participant of this booking", 403);

    switch (action) {
      case "confirm": {
        if (!isPro) throw new HttpError("Only the professional can confirm", 403);
        if (!["PENDING", "REQUEST_RECEIVED"].includes(booking.status)) throw new HttpError(`Cannot confirm from ${booking.status}`, 400);
        await db.booking.update({ where: { id }, data: { status: "PAYMENT_PENDING" } });
        await db.jobUpdate.create({ data: { bookingId: id, status: "PAYMENT_PENDING", note: "Booking confirmed by professional — awaiting payment" } });
        await notifyUser({
          userId: booking.customerId,
          type: "BOOKING",
          title: "Booking confirmed",
          body: `Professional confirmed booking ${booking.bookingNumber}. Complete payment to lock it in.`,
          link: "/account",
        });
        break;
      }
      case "reject": {
        if (!isPro) throw new HttpError("Only the professional can reject", 403);
        if (!["PENDING", "REQUEST_RECEIVED"].includes(booking.status)) throw new HttpError(`Cannot reject from ${booking.status}`, 400);
        await db.booking.update({ where: { id }, data: { status: "CANCELLED" } });
        await db.jobUpdate.create({ data: { bookingId: id, status: "CANCELLED", note: body.note ?? "Rejected by professional" } });
        await notifyUser({
          userId: booking.customerId,
          type: "BOOKING",
          title: "Booking declined",
          body: `Your request ${booking.bookingNumber} was declined.`,
          link: "/account",
        });
        break;
      }
      case "pay": {
        if (!isCustomer) throw new HttpError("Only the customer can pay", 403);
        if (!["PAYMENT_PENDING", "ACCEPTED", "QUOTATION_SENT"].includes(booking.status)) throw new HttpError(`Booking is not awaiting payment (${booking.status})`, 400);
        const paymentRef = await createBookingPaymentIntent(booking.id);
        return NextResponse.json({
          ok: true,
          paymentRef,
          amountMinor: moneyNum(booking.agreedAmount),
          redirect: `/orders/${booking.bookingNumber}/pay?intent=${paymentRef}&type=booking`,
        });
      }
      case "start": {
        if (!isPro) throw new HttpError("Only the professional can start work", 403);
        if (!["CONFIRMED", "SCHEDULED"].includes(booking.status)) throw new HttpError(`Cannot start from ${booking.status}`, 400);
        await db.booking.update({ where: { id }, data: { status: "IN_PROGRESS" } });
        await db.jobUpdate.create({ data: { bookingId: id, status: "IN_PROGRESS", note: "Job started on site" } });
        await notifyUser({
          userId: booking.customerId,
          type: "BOOKING",
          title: "Job in progress",
          body: `Work on ${booking.bookingNumber} has started.`,
          link: "/account",
        });
        break;
      }
      case "complete": {
        if (!isPro) throw new HttpError("Only the professional can mark completion", 403);
        if (booking.status !== "IN_PROGRESS") throw new HttpError(`Cannot complete from ${booking.status}`, 400);
        await db.booking.update({ where: { id }, data: { status: "COMPLETED" } });
        await db.jobUpdate.create({ data: { bookingId: id, status: "COMPLETED", note: body.note ?? "Job completed — customer confirmation pending" } });
        await notifyUser({
          userId: booking.customerId,
          type: "BOOKING",
          title: "Job completed",
          body: `Professional marked ${booking.bookingNumber} complete. Please confirm.`,
          link: "/account",
        });
        break;
      }
      case "confirm_done": {
        if (!isCustomer) throw new HttpError("Only the customer can confirm completion", 403);
        if (booking.status !== "COMPLETED") throw new HttpError(`Cannot confirm from ${booking.status}`, 400);
        await db.booking.update({ where: { id }, data: { status: "CUSTOMER_CONFIRMED" } });
        // The commission snapshot was created at payment settlement; customer
        // confirmation releases the earning for withdrawal.
        await db.jobUpdate.create({ data: { bookingId: id, status: "CUSTOMER_CONFIRMED", note: "Customer confirmed completion" } });
        await notifyUser({
          userId: booking.professional.userId,
          type: "BOOKING",
          title: "Job confirmed by customer",
          body: `${booking.bookingNumber} complete — earnings released for settlement.`,
          link: "/pro/jobs",
        });
        break;
      }
      case "cancel": {
        if (!["PENDING", "REQUEST_RECEIVED", "PAYMENT_PENDING"].includes(booking.status)) throw new HttpError("Booking can no longer be cancelled", 400);
        if (!isCustomer && !isPro) throw new HttpError("Not allowed", 403);
        await db.booking.update({ where: { id }, data: { status: "CANCELLED" } });
        await notifyUser({
          userId: isCustomer ? booking.professional.userId : booking.customerId,
          type: "BOOKING",
          title: "Booking cancelled",
          body: `${booking.bookingNumber} was cancelled.`,
          link: "/account",
        });
        break;
      }
      case "dispute": {
        if (!isCustomer) throw new HttpError("Only the customer can open a dispute", 403);
        await db.booking.update({ where: { id }, data: { status: "DISPUTED" } });
        await db.dispute.create({
          data: {
            bookingId: booking.id,
            openedById: session.user.id,
            subject: body.note ?? "Dispute opened",
            description: body.note ?? "",
            status: "OPEN",
          },
        });
        break;
      }
      case "schedule": {
        if (!isPro && !isCustomer) throw new HttpError("Not allowed", 403);
        await db.booking.update({
          where: { id },
          data: { status: "SCHEDULED", scheduledDate: body.scheduledAt ? new Date(body.scheduledAt) : booking.scheduledDate },
        });
        break;
      }
      default:
        throw new HttpError(`Unknown action "${action}"`, 400);
    }
    return NextResponse.json({ ok: true });
  } catch (e) {
    return fail(e);
  }
}
