// Central payment system (spec §13) — pluggable adapter architecture.
// MVP ships simulated adapters (Mobile Money TZ + Card). Real gateways
// (M-Pesa Daraja, Tigo Pesa, Airtel, Stripe, banks) implement the same
// adapter interface — never trust frontend success.
import "server-only";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/prisma";
import { settlePaymentIntent } from "@/lib/payments/settle";

export type PaymentAdapter = {
  code: string;
  name: string;
  method: "MOBILE_MONEY" | "CARD" | "BANK" | "INTERNATIONAL";
  countries: string[];
  /** Provider-specific instructions rendered on the payment page. */
  instructions: string;
};

export const PAYMENT_ADAPTERS: PaymentAdapter[] = [
  {
    code: "mpesa-sim",
    name: "M-Pesa (Simulated)",
    method: "MOBILE_MONEY",
    countries: ["TZ"],
    instructions: "Enter your Vodacom M-Pesa PIN on the prompt sent to your phone. (MVP simulation — no real charge.)",
  },
  {
    code: "mixx-sim",
    name: "Mixx by Yas / Tigo Pesa (Simulated)",
    method: "MOBILE_MONEY",
    countries: ["TZ"],
    instructions: "Approve the payment request on your Mixx by Yas wallet. (MVP simulation.)",
  },
  {
    code: "card-sim",
    name: "Card (Visa/Mastercard — Simulated)",
    method: "CARD",
    countries: ["*"],
    instructions: "3-D Secure verification is simulated for the MVP build.",
  },
];

export function getAdapter(code: string): PaymentAdapter | null {
  return PAYMENT_ADAPTERS.find((a) => a.code === code) ?? null;
}

export type WebhookConfirmation = {
  intentReference: string;
  providerCode: string;
  /** Unique provider event id — guarantees exactly-once processing. */
  eventId: string;
  success: boolean;
  failureReason?: string;
};

/**
 * Simulated gateway webhook confirmation.
 *
 * In production the provider calls /api/payments/webhook with a signed
 * payload; the flow (record event → validate → settle) is identical.
 * The frontend can NEVER mark a payment successful — only this
 * server-side path can, and settlement always goes through
 * settlePaymentIntent (commission snapshot + balanced ledger entries).
 */
export async function confirmPaymentViaWebhook(input: WebhookConfirmation) {
  const intent = await db.paymentIntent.findUnique({ where: { reference: input.intentReference } });
  if (!intent) throw new Error("Payment intent not found");

  // Record the webhook event exactly once (unique eventId).
  try {
    await db.paymentWebhookEvent.create({
      data: {
        provider: input.providerCode,
        eventId: input.eventId,
        payload: input as unknown as Prisma.InputJsonValue,
        processed: false,
      },
    });
  } catch {
    // Duplicate eventId — the event was already recorded.
    return { ok: true, duplicate: true, reference: intent.reference, status: intent.status };
  }

  if (intent.status === "CONFIRMED") {
    await db.paymentWebhookEvent.update({ where: { eventId: input.eventId }, data: { processed: true } });
    return { ok: true, reference: intent.reference, status: "CONFIRMED" };
  }

  if (!input.success) {
    await db.paymentIntent.update({
      where: { id: intent.id },
      data: { status: "FAILED", rawResponse: { eventId: input.eventId, reason: input.failureReason ?? "declined" } },
    });
    await db.paymentWebhookEvent.update({ where: { eventId: input.eventId }, data: { processed: true } });
    return { ok: true, reference: intent.reference, status: "FAILED" };
  }

  // Success: mark SENT, then settle (idempotent — safe to re-run).
  await db.paymentIntent.update({
    where: { id: intent.id },
    data: { status: "SENT", rawResponse: { eventId: input.eventId, provider: input.providerCode } },
  });
  await settlePaymentIntent(intent.id);
  await db.paymentWebhookEvent.update({ where: { eventId: input.eventId }, data: { processed: true } });
  return { ok: true, reference: intent.reference, status: "CONFIRMED" };
}
