import { NextResponse } from 'next/server';

/**
 * Payments are intentionally fail-closed until a real provider adapter and
 * provider-specific signature verification are configured.
 *
 * Never accept a client-supplied "outcome" as proof of payment. A provider
 * integration must verify the raw request body/signature before settlement.
 */
export async function POST() {
  return NextResponse.json(
    { received: false, error: 'payment_webhook_not_configured' },
    { status: 503 },
  );
}

export async function GET() {
  return NextResponse.json(
    { status: 'disabled', reason: 'provider_not_configured' },
    { status: 503 },
  );
}
