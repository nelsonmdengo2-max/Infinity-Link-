import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { FINANCE_ROLES } from "@/lib/constants";
import { isUuid } from "@/lib/ids";
import { postLedgerEntries } from "@/lib/ledger";
import { formatTZS } from "@/lib/money";
import { notifyUser, audit } from "@/lib/notify";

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
 * PATCH /api/withdrawals/{id} {action: "review"|"approve"|"reject"|"mark_paid"}
 * Finance role required; every state change is audit-logged and marking a
 * payout paid posts the balancing ledger entries.
 */
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await getSession();
    if (!session) throw new HttpError("Login required", 401);
    if (!FINANCE_ROLES.some((role) => session.roles.includes(role))) {
      throw new HttpError("Finance role required", 403);
    }
    const { id } = await params;
    if (!isUuid(id)) throw new HttpError("Invalid payout id", 400);
    const body = (await req.json()) as { action?: string; note?: string };
    const payout = await db.payout.findUnique({ where: { id } });
    if (!payout) throw new HttpError("Withdrawal not found", 404);
    // Polymorphic profile reference: resolve the owner for notifications/audit.
    const ownerProfile = payout.profileType === "VENDOR"
      ? await db.vendorProfile.findUnique({ where: { id: payout.profileId }, select: { userId: true } })
      : await db.professionalProfile.findUnique({ where: { id: payout.profileId }, select: { userId: true } });
    const recipientId = ownerProfile?.userId ?? null;
    const action = body.action ?? "";

    switch (action) {
      case "review":
        await db.payout.update({ where: { id }, data: { status: "UNDER_REVIEW", notes: body.note ?? payout.notes } });
        break;
      case "approve":
        await db.payout.update({ where: { id }, data: { status: "APPROVED", notes: body.note ?? payout.notes } });
        if (recipientId) {
          await notifyUser({
            userId: recipientId,
            type: "WITHDRAWAL",
            title: "Withdrawal approved",
            body: `${formatTZS(payout.amount)} is being processed.`,
            link: "/account",
          });
        }
        break;
      case "reject":
        await db.payout.update({ where: { id }, data: { status: "REJECTED", notes: body.note ?? "Rejected by finance" } });
        if (recipientId) {
          await notifyUser({
            userId: recipientId,
            type: "WITHDRAWAL",
            title: "Withdrawal rejected",
            body: body.note ?? "Contact support for details.",
            link: "/account",
          });
        }
        break;
      case "mark_paid": {
        if (!["APPROVED", "PROCESSING"].includes(payout.status)) throw new HttpError(`Cannot mark paid from ${payout.status}`, 400);
        await db.$transaction(async (tx) => {
          await tx.payout.update({ where: { id }, data: { status: "PAID", processedAt: new Date(), notes: body.note ?? payout.notes } });
          // immutable ledger: payable is cleared as the money leaves the platform
          const payableCode = payout.profileType === "VENDOR" ? "VENDOR_PAYABLE" : "PROFESSIONAL_PAYABLE";
          await postLedgerEntries(tx, {
            reference: `LT-PO-${payout.id}`,
            description: `Payout ${payout.id} (${payout.profileType})`,
            entries: [
              { accountCode: payableCode, side: "DEBIT", amount: payout.amount },
              { accountCode: "PAYMENT_CLEARING", side: "CREDIT", amount: payout.amount },
            ],
          });
        });
        if (recipientId) {
          await notifyUser({
            userId: recipientId,
            type: "WITHDRAWAL",
            title: "Withdrawal paid",
            body: `${formatTZS(payout.amount)} sent via ${payout.method}.`,
            link: "/account",
          });
        }
        break;
      }
      default:
        throw new HttpError("Unknown action", 400);
    }
    await audit(db, {
      actorId: session.user.id,
      action: `PAYOUT_${action.toUpperCase()}`,
      entity: "Payout",
      entityId: id,
      metadata: { note: body.note ?? null, amount: payout.amount.toString(), profileType: payout.profileType },
    });
    return NextResponse.json({ ok: true });
  } catch (e) {
    return fail(e);
  }
}
