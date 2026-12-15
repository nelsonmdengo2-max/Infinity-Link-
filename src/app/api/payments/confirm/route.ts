import { NextResponse } from "next/server";

/**
 * Disabled by default. A user-authenticated request is not a payment
 * provider, and must never be allowed to report its own payment as successful.
 */
export async function POST() {
  return NextResponse.json(
    { ok: false, error: "payment_provider_not_configured" },
    { status: 503 },
  );
}
