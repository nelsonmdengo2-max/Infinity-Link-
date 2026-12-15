import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/prisma";
import { isUuid } from "@/lib/ids";
import { getSession } from "@/lib/auth";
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
 * POST /api/project-requests/{id}/quotations — professional submits quotation
 * {amountMinor, timelineDays, message, items?: [{description, qty, unitPriceMinor}]}
 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await getSession();
    if (!session) throw new HttpError("Login required", 401);
    const pro = await db.professionalProfile.findUnique({ where: { userId: session.user.id } });
    if (!pro) throw new HttpError("Professional profile required", 403);
    if (pro.status !== "APPROVED") throw new HttpError("Only approved professionals can quote", 403);

    const { id } = await params;
    if (!isUuid(id)) throw new HttpError("Invalid request id", 400);
    const pr = await db.projectRequest.findUnique({ where: { id } });
    if (!pr) throw new HttpError("Project request not found", 404);
    if (pr.status !== "OPEN" && pr.status !== "QUOTATIONS_RECEIVED") throw new HttpError("Request is closed", 400);

    const body = (await req.json()) as {
      amountMinor?: number;
      timelineDays?: number | null;
      message?: string | null;
      items?: Array<{ description: string; qty?: number; unitPriceMinor?: number }>;
    };
    if (!body.amountMinor || body.amountMinor <= 0) throw new HttpError("Valid amount required", 400);
    const amount = new Prisma.Decimal(Math.round(body.amountMinor)).div(100).toFixed(2);
    // Timeline and line items have no dedicated columns — they fold into the message.
    const messageParts = [body.message?.trim() || ""];
    if (body.timelineDays) messageParts.push(`Timeline: ${body.timelineDays} days`);
    if (body.items?.length) {
      for (const item of body.items) {
        const unitPrice = item.unitPriceMinor ? new Prisma.Decimal(Math.round(item.unitPriceMinor)).div(100).toFixed(2) : null;
        messageParts.push(`• ${item.description}${item.qty ? ` ×${item.qty}` : ""}${unitPrice ? ` — TZS ${unitPrice}` : ""}`);
      }
    }
    const message = messageParts.filter(Boolean).join("\n") || null;

    const existing = await db.quotation.findUnique({
      where: { projectRequestId_professionalProfileId: { projectRequestId: id, professionalProfileId: pro.id } },
    });
    let quotation;
    if (existing) {
      quotation = await db.quotation.update({
        where: { id: existing.id },
        data: { amount, timeline: body.timelineDays ? `${body.timelineDays} days` : null, message, status: "SENT" },
      });
    } else {
      quotation = await db.quotation.create({
        data: {
          projectRequestId: id,
          professionalProfileId: pro.id,
          amount,
          timeline: body.timelineDays ? `${body.timelineDays} days` : null,
          message,
          status: "SENT",
        },
      });
    }

    await db.projectRequest.update({ where: { id }, data: { status: "QUOTATIONS_RECEIVED" } });
    await notifyUser({
      userId: pr.customerId,
      type: "QUOTATION",
      title: "New quotation received",
      body: `${pro.displayName} quoted for "${pr.title}".`,
      link: "/account",
    });
    return NextResponse.json({ ok: true, quotationId: quotation.id, reference: quotation.id });
  } catch (e) {
    return fail(e);
  }
}
