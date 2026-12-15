import { NextResponse } from 'next/server';
import { db } from '@/lib/prisma';
import { settlePaymentIntent } from '@/lib/payments/settle';

/**
 * Mock payment provider webhook.
 *
 * Expected JSON body:
 * {
 *   "provider": "MOCK",
 *   "eventId": "evt-unique-id",            // idempotency for the webhook itself
 *   "reference": "ILP-XXXX-XXXX",          // PaymentIntent.reference
 *   "outcome": "success" | "failure",
 *   "idempotencyKey": "..."                // optional, verified against the intent
 * }
 *
 * Real providers (M-Pesa / Tigo Pesa / card acquirers) plug in here with their
 * own signature verification; the event log and idempotency behaviour stay the same.
 */
export async function POST(request: Request) {
  let payload: Record<string, unknown>;
  try {
    payload = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ received: false, error: 'invalid_json' }, { status: 400 });
  }

  const provider = typeof payload.provider === 'string' && payload.provider ? payload.provider : 'MOCK';
  const eventId = typeof payload.eventId === 'string' ? payload.eventId : '';
  const reference = typeof payload.reference === 'string' ? payload.reference : '';
  const idempotencyKey = typeof payload.idempotencyKey === 'string' ? payload.idempotencyKey : '';
  const outcome = payload.outcome === 'success' ? 'success' : payload.outcome === 'failure' ? 'failure' : '';

  if (!eventId || !reference || !outcome) {
    return NextResponse.json({ received: false, error: 'missing_fields' }, { status: 400 });
  }

  // Webhook event log — unique eventId guarantees exactly-once processing.
  try {
    await db.paymentWebhookEvent.create({
      data: { provider, eventId, payload: payload as never, processed: false },
    });
  } catch {
    return NextResponse.json({ received: true, duplicate: true, note: 'event already recorded' }, { status: 200 });
  }

  const intent = await db.paymentIntent.findUnique({ where: { reference } });
  if (!intent) {
    return NextResponse.json({ received: true, processed: false, error: 'intent_not_found' }, { status: 200 });
  }
  if (idempotencyKey && intent.idempotencyKey !== idempotencyKey) {
    return NextResponse.json({ received: true, processed: false, error: 'idempotency_key_mismatch' }, { status: 200 });
  }
  if (intent.status === 'CONFIRMED') {
    return NextResponse.json({ received: true, processed: true, note: 'already_confirmed' }, { status: 200 });
  }

  if (outcome === 'success') {
    try {
      await db.paymentIntent.update({
        where: { id: intent.id },
        data: { status: 'SENT', rawResponse: { webhook: eventId, at: new Date().toISOString() } },
      });
      await settlePaymentIntent(intent.id);
    } catch (e) {
      return NextResponse.json({ received: true, processed: false, error: 'settlement_failed', detail: (e as Error).message }, { status: 200 });
    }
  } else {
    await db.paymentIntent.update({
      where: { id: intent.id },
      data: { status: 'FAILED', rawResponse: { webhook: eventId, at: new Date().toISOString() } },
    });
  }

  await db.paymentWebhookEvent.update({ where: { eventId }, data: { processed: true } });
  return NextResponse.json({ received: true, processed: true, outcome }, { status: 200 });
}

export async function GET() {
  return NextResponse.json({ status: 'ready', provider: 'MOCK' }, { status: 200 });
}
