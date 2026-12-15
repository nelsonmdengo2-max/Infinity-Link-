import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { confirmPaymentViaWebhook } from "@/lib/payments";

/**
 * POST {intentReference, providerCode, success?, failureReason?, eventId?}
 * Simulated gateway confirmation used by the pay page. Requires an
 * authenticated session so only the payer can trigger confirmation, and
 * the intent must belong to that payer's order or booking. Settlement
 * happens server-side via settlePaymentIntent (never client-trusted).
 */
export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Login required" }, { status: 401 });

  let body: { intentReference?: string; providerCode?: string; success?: boolean; failureReason?: string; eventId?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }
  const { intentReference, providerCode, success = true, failureReason } = body;
  if (!intentReference || !providerCode) {
    return NextResponse.json({ error: "intentReference and providerCode required" }, { status: 400 });
  }

  const intent = await db.paymentIntent.findUnique({
    where: { reference: intentReference },
    include: { order: { select: { userId: true } }, booking: { select: { customerId: true } } },
  });
  if (!intent) return NextResponse.json({ error: "Payment intent not found" }, { status: 404 });

  const ownerId = intent.order?.userId ?? intent.booking?.customerId;
  if (!ownerId || ownerId !== session.user.id) {
    return NextResponse.json({ error: "Not allowed" }, { status: 403 });
  }

  try {
    const result = await confirmPaymentViaWebhook({
      intentReference,
      providerCode,
      eventId: body.eventId ?? `${intentReference}-${Date.now()}`,
      success,
      failureReason: success ? undefined : failureReason,
    });
    return NextResponse.json(result);
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Server error" }, { status: 500 });
  }
}
