import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { nextBookingNumber } from "@/lib/ids";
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

/** GET my bookings (as customer) or jobs (as professional) */
export async function GET(req: NextRequest) {
  try {
    const session = await getSession();
    if (!session) throw new HttpError("Login required", 401);
    const asPro = req.nextUrl.searchParams.get("as") === "pro";
    if (asPro) {
      const pro = await db.professionalProfile.findUnique({ where: { userId: session.user.id } });
      if (!pro) return NextResponse.json({ items: [] });
      const items = await db.booking.findMany({
        where: { professionalProfileId: pro.id },
        orderBy: { createdAt: "desc" },
        include: { customer: { select: { name: true } }, service: true },
      });
      return NextResponse.json({ items });
    }
    const items = await db.booking.findMany({
      where: { customerId: session.user.id },
      orderBy: { createdAt: "desc" },
      include: { professional: { select: { displayName: true } }, service: true },
    });
    return NextResponse.json({ items });
  } catch (e) {
    return fail(e);
  }
}

/**
 * POST — MODE A direct booking (spec §10):
 * {serviceId, scheduledAt, notes, address, contactPhone}
 * CUSTOM_QUOTATION services are redirected to a quotation request.
 */
export async function POST(req: NextRequest) {
  try {
    const session = await getSession();
    if (!session) throw new HttpError("Login required", 401);
    const body = (await req.json()) as {
      serviceId?: string;
      scheduledAt?: string | null;
      notes?: string | null;
      address?: string | null;
      contactPhone?: string | null;
    };

    const service = await db.professionalService.findUnique({
      where: { id: body.serviceId ?? "" },
      include: { professionalProfile: true },
    });
    if (!service || service.status !== "PUBLISHED") throw new HttpError("Service not available", 404);
    if (service.pricingMethod === "CUSTOM_QUOTATION") {
      return NextResponse.json({ ok: false, requiresQuotation: true, message: "This service requires a quotation request first." });
    }
    if (service.professionalProfile.status !== "APPROVED") throw new HttpError("Professional is not accepting bookings", 400);

    const notesParts = [body.notes?.trim(), body.address?.trim() ? `Site address: ${body.address.trim()}` : "", body.contactPhone?.trim() ? `Contact phone: ${body.contactPhone.trim()}` : ""]
      .filter(Boolean)
      .join("\n");
    const commissionRate = await resolveCommissionRate("SERVICE", { professionalProfileId: service.professionalProfileId });

    const booking = await db.booking.create({
      data: {
        bookingNumber: await nextBookingNumber(),
        mode: "DIRECT_BOOKING",
        customerId: session.user.id,
        professionalProfileId: service.professionalProfileId,
        serviceId: service.id,
        scheduledDate: body.scheduledAt ? new Date(body.scheduledAt) : null,
        agreedAmount: service.basePrice ?? "0.00",
        commissionRate,
        status: "PENDING",
        notes: notesParts || null,
      },
    });
    await notifyUser({
      userId: service.professionalProfile.userId,
      type: "BOOKING",
      title: "New booking request",
      body: `${session.user.name} requested "${service.title}". Confirm or reject.`,
      link: "/pro/jobs",
    });
    return NextResponse.json({ ok: true, bookingId: booking.id, reference: booking.bookingNumber });
  } catch (e) {
    return fail(e);
  }
}
