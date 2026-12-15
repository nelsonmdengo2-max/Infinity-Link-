import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { ADMIN_ROLES } from "@/lib/constants";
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

/** GET pending queues by type */
export async function GET() {
  try {
    const session = await getSession();
    if (!session || !ADMIN_ROLES.some((role) => session.roles.includes(role))) throw new HttpError("Admin access required", 403);
    const [vendorProfiles, pros, products] = await Promise.all([
      db.vendorProfile.findMany({ where: { status: "PENDING_APPROVAL" }, include: { user: { select: { name: true, email: true } } } }),
      db.professionalProfile.findMany({
        where: { status: "PENDING_APPROVAL" },
        include: { user: { select: { name: true, email: true } }, services: { include: { category: true } } },
      }),
      db.product.findMany({ where: { status: "PENDING_REVIEW" }, include: { vendorProfile: true, category: true } }),
    ]);
    // Shops no longer carry a pending state — vendor approval governs shop status.
    return NextResponse.json({ vendorProfiles, shops: [], pros, products });
  } catch (e) {
    return fail(e);
  }
}

/**
 * POST {type: "vendor"|"professional"|"product"|"shop", id, action: "approve"|"reject"|"suspend"|"feature"|"verify"|"unsuspend"}
 * Every decision is audit-logged and notifies the user.
 */
export async function POST(req: NextRequest) {
  try {
    const session = await getSession();
    if (!session) throw new HttpError("Login required", 401);
    if (!ADMIN_ROLES.some((role) => session.roles.includes(role))) throw new HttpError("Moderation permission required", 403);

    const body = (await req.json()) as { type?: string; id?: string; action?: string; note?: string };
    const { id } = body;
    const type = body.type ?? "";
    const action = body.action ?? "";
    const note = body.note ?? null;
    const auditAction = `${type.toUpperCase()}_${action.toUpperCase()}`;

    if (type === "vendor") {
      const vp = await db.vendorProfile.findUnique({ where: { id: id ?? "" }, include: { shop: true } });
      if (!vp) throw new HttpError("Vendor not found", 404);
      const status = action === "approve" ? "APPROVED" : action === "reject" ? "REJECTED" : action === "suspend" ? "SUSPENDED" : null;
      if (!status) throw new HttpError("Unknown action", 400);
      await db.$transaction(async (tx) => {
        await tx.vendorProfile.update({ where: { id }, data: { status, verified: action === "approve" ? true : vp.verified } });
        if (vp.shop) {
          await tx.shop.update({
            where: { id: vp.shop.id },
            data: { status: status === "APPROVED" ? "ACTIVE" : status === "SUSPENDED" ? "SUSPENDED" : vp.shop.status },
          });
        }
      });
      await notifyUser({
        userId: vp.userId,
        type: "APPROVAL",
        title: action === "approve" ? "Shop approved" : `Application ${status.toLowerCase()}`,
        body: action === "approve" ? "Your shop is live — you can publish products now." : note ?? "",
        link: "/vendor",
      });
    } else if (type === "professional") {
      const pp = await db.professionalProfile.findUnique({ where: { id: id ?? "" } });
      if (!pp) throw new HttpError("Professional not found", 404);
      const status = action === "approve" ? "APPROVED" : action === "reject" ? "REJECTED" : action === "suspend" ? "SUSPENDED" : null;
      if (!status) throw new HttpError("Unknown action", 400);
      await db.professionalProfile.update({
        where: { id },
        data: { status, verified: action === "approve" ? true : pp.verified },
      });
      await notifyUser({
        userId: pp.userId,
        type: "APPROVAL",
        title: action === "approve" ? "Profile approved" : `Application ${status.toLowerCase()}`,
        body: action === "approve" ? "Your professional profile is live. Publish services to receive bookings." : note ?? "",
        link: "/pro",
      });
    } else if (type === "product") {
      const p = await db.product.findUnique({ where: { id: id ?? "" }, include: { vendorProfile: { select: { userId: true } } } });
      if (!p) throw new HttpError("Product not found", 404);
      if (action === "approve") await db.product.update({ where: { id }, data: { status: "PUBLISHED" } });
      else if (action === "reject" || action === "suspend") await db.product.update({ where: { id }, data: { status: "SUSPENDED" } });
      else if (action === "feature") await db.product.update({ where: { id }, data: { featured: true } });
      else throw new HttpError("Unknown action", 400);
      if (action === "approve" || action === "reject" || action === "suspend") {
        await notifyUser({
          userId: p.vendorProfile.userId,
          type: "APPROVAL",
          title: action === "approve" ? "Product published" : `Product ${action}ed`,
          body: p.title,
          link: "/vendor/products",
        });
      }
    } else if (type === "shop") {
      const s = await db.shop.findUnique({ where: { id: id ?? "" } });
      if (!s) throw new HttpError("Shop not found", 404);
      // Shop only exposes ACTIVE | SUSPENDED — verify/feature toggles were removed with the old schema.
      if (action === "approve") await db.shop.update({ where: { id }, data: { status: "ACTIVE" } });
      else if (action === "suspend") await db.shop.update({ where: { id }, data: { status: "SUSPENDED" } });
      else throw new HttpError("Unknown action", 400);
    } else {
      throw new HttpError("Unknown type", 400);
    }

    await audit(db, {
      actorId: session.user.id,
      action: auditAction,
      entity: type,
      entityId: id ?? null,
      metadata: note ? { note } : undefined,
    });
    return NextResponse.json({ ok: true });
  } catch (e) {
    return fail(e);
  }
}
