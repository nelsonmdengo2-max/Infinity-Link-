import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { formatTZS } from "@/lib/money";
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

/** Legacy clients send minor units; the schema stores major-unit TZS decimals. */
function minorToMajorString(value: unknown): string | null {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) return null;
  return new Prisma.Decimal(Math.round(value)).div(100).toFixed(2);
}

/** GET — customer: my project requests; pro: open requests I can quote on */
export async function GET(req: NextRequest) {
  try {
    const session = await getSession();
    if (!session) throw new HttpError("Login required", 401);
    const asPro = req.nextUrl.searchParams.get("as") === "pro";
    if (asPro) {
      const pro = await db.professionalProfile.findUnique({ where: { userId: session.user.id } });
      if (!pro) return NextResponse.json({ items: [] });
      const items = await db.projectRequest.findMany({
        where: { status: { in: ["OPEN", "QUOTATIONS_RECEIVED"] } },
        orderBy: { createdAt: "desc" },
        take: 50,
        include: {
          quotations: { where: { professionalProfileId: pro.id } },
          customer: { select: { name: true } },
        },
      });
      return NextResponse.json({ items });
    }
    const items = await db.projectRequest.findMany({
      where: { customerId: session.user.id },
      orderBy: { createdAt: "desc" },
      include: { quotations: true, bookings: true },
    });
    return NextResponse.json({ items });
  } catch (e) {
    return fail(e);
  }
}

/**
 * POST — MODE B: quotation request (spec §10)
 * {title, description, categoryId, regionId, dimensions, budgetMin?, budgetMax?, images?}
 * No commission is charged for submitting requests or quotations.
 */
export async function POST(req: NextRequest) {
  try {
    const session = await getSession();
    if (!session) throw new HttpError("Login required", 401);
    const body = (await req.json()) as {
      title?: string;
      description?: string;
      categoryId?: string | null;
      regionId?: string | null;
      dimensions?: string | null;
      budgetMinMinor?: number | null;
      budgetMaxMinor?: number | null;
      images?: string[];
    };
    const title = body.title?.trim();
    const description = body.description?.trim();
    if (!title || !description) throw new HttpError("Title and description required", 400);
    if (!body.categoryId) throw new HttpError("Category required", 400);
    const category = await db.professionalCategory.findUnique({ where: { id: body.categoryId } });
    if (!category) throw new HttpError("Invalid category", 400);

    // Budget range has no dedicated columns — it is folded into the description.
    const budgetMin = minorToMajorString(body.budgetMinMinor);
    const budgetMax = minorToMajorString(body.budgetMaxMinor);
    const budgetLine = budgetMin || budgetMax ? `\nBudget: ${budgetMin ? formatTZS(budgetMin) : "—"} – ${budgetMax ? formatTZS(budgetMax) : "—"}` : "";
    const region = body.regionId ? ((await db.region.findUnique({ where: { id: body.regionId } }))?.name ?? null) : null;

    const pr = await db.projectRequest.create({
      data: {
        customerId: session.user.id,
        title,
        description: `${description}${budgetLine}`,
        categoryId: body.categoryId,
        region,
        dimensions: body.dimensions ? ({ text: body.dimensions } as Prisma.InputJsonValue) : Prisma.JsonNull,
        imageUrls: body.images?.length ? body.images : [],
        status: "OPEN",
      },
    });

    // notify matching approved professionals (category match, else all)
    const pros = await db.professionalProfile.findMany({
      where: { status: "APPROVED", ...(body.categoryId ? { services: { some: { categoryId: body.categoryId } } } : {}) },
      select: { userId: true },
      take: 100,
    });
    for (const p of pros) {
      await notifyUser({ userId: p.userId, type: "QUOTATION", title: "New quotation request", body: `"${title}" — submit your quotation.`, link: "/pro/quotations" });
    }
    return NextResponse.json({ ok: true, reference: pr.id, id: pr.id });
  } catch (e) {
    return fail(e);
  }
}
