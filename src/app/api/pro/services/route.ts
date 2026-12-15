import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { PRICING_METHODS } from "@/lib/constants";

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
function toMajor(value: number): string {
  return new Prisma.Decimal(Math.round(value)).div(100).toFixed(2);
}

/** Maps legacy serviceLocation values onto the locationType enum. */
function locationTypeFrom(value: string | null | undefined): string {
  switch (value) {
    case "REMOTE":
      return "REMOTE";
    case "BOTH":
      return "BOTH";
    default:
      return "ONSITE"; // ON_SITE and IN_SHOP are both on-site delivery
  }
}

/** POST /api/pro/services — create a service listing (PENDING_REVIEW) */
export async function POST(req: NextRequest) {
  try {
    const session = await getSession();
    if (!session) throw new HttpError("Login required", 401);
    const pro = await db.professionalProfile.findUnique({ where: { userId: session.user.id } });
    if (!pro) throw new HttpError("Professional profile required", 403);
    if (pro.status !== "APPROVED") throw new HttpError("Profile must be approved first", 403);

    const body = (await req.json()) as {
      title?: string;
      description?: string;
      categoryId?: string;
      pricingMethod?: string;
      basePriceMinor?: number;
      estimatedDuration?: string | null;
      serviceLocation?: string;
    };
    const title = body.title?.trim();
    const description = body.description?.trim();
    if (!title || !description || !body.categoryId || !body.pricingMethod || body.basePriceMinor == null) {
      throw new HttpError("Missing required service fields", 400);
    }
    if (!(PRICING_METHODS as readonly string[]).includes(body.pricingMethod)) throw new HttpError("Invalid pricing method", 400);
    const cat = await db.professionalCategory.findUnique({ where: { id: body.categoryId } });
    if (!cat) throw new HttpError("Invalid category", 400);

    const service = await db.professionalService.create({
      data: {
        professionalProfileId: pro.id,
        categoryId: body.categoryId,
        title,
        description,
        pricingMethod: body.pricingMethod,
        basePrice: toMajor(body.basePriceMinor),
        estimatedDuration: body.estimatedDuration ?? null,
        locationType: locationTypeFrom(body.serviceLocation),
        status: "PENDING_REVIEW",
      },
    });
    return NextResponse.json({ ok: true, serviceId: service.id });
  } catch (e) {
    return fail(e);
  }
}

/** PATCH /api/pro/services {id, action: "archive"|"publish"|"update", basePriceMinor?, description?} */
export async function PATCH(req: NextRequest) {
  try {
    const session = await getSession();
    if (!session) throw new HttpError("Login required", 401);
    const pro = await db.professionalProfile.findUnique({ where: { userId: session.user.id } });
    if (!pro) throw new HttpError("Professional profile required", 403);
    const body = (await req.json()) as { id?: string; action?: string; basePriceMinor?: number; description?: string };
    const service = await db.professionalService.findUnique({ where: { id: body.id ?? "" } });
    if (!service || service.professionalProfileId !== pro.id) throw new HttpError("Service not found", 404);
    const action = body.action ?? "";

    if (action === "archive") {
      await db.professionalService.update({ where: { id: service.id }, data: { status: "ARCHIVED" } });
    } else if (action === "publish") {
      // Re-submit for moderation; admins flip it to PUBLISHED on approval.
      await db.professionalService.update({ where: { id: service.id }, data: { status: "PENDING_REVIEW" } });
    } else if (action === "update") {
      await db.professionalService.update({
        where: { id: service.id },
        data: {
          ...(body.basePriceMinor != null ? { basePrice: toMajor(body.basePriceMinor) } : {}),
          ...(body.description ? { description: body.description } : {}),
          status: "PENDING_REVIEW",
        },
      });
    } else {
      throw new HttpError("Unknown action", 400);
    }
    return NextResponse.json({ ok: true });
  } catch (e) {
    return fail(e);
  }
}
