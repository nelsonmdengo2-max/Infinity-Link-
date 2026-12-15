import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { uniqueVendorSlug, uniqueShopSlug, uniqueProfessionalSlug } from "@/lib/ids";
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

/** Clients append the region name to the address after an em dash. */
function regionFromAddress(address: string | null | undefined): string | null {
  if (!address) return null;
  const idx = address.lastIndexOf("—");
  const region = idx >= 0 ? address.slice(idx + 1).trim() : "";
  return region || null;
}

async function grantRole(userId: string, roleName: string): Promise<void> {
  const role = await db.role.upsert({ where: { name: roleName }, create: { name: roleName, permissions: [] }, update: {} });
  await db.userRole.upsert({ where: { userId_roleId: { userId, roleId: role.id } }, create: { userId, roleId: role.id }, update: {} });
}

/**
 * POST /api/onboarding {type: "vendor" | "professional", ...}
 * Registration is FREE (spec §1). Creates profile with PENDING_APPROVAL
 * and grants the corresponding role. One account, many roles (spec §5).
 */
export async function POST(req: NextRequest) {
  try {
    const session = await getSession();
    if (!session) throw new HttpError("Login required", 401);
    const body = (await req.json()) as Record<string, unknown>;
    const type = body.type as "vendor" | "professional";

    if (type === "vendor") {
      const existing = await db.vendorProfile.findUnique({ where: { userId: session.user.id } });
      if (existing) throw new HttpError("Vendor profile already exists", 409);
      const businessName = typeof body.businessName === "string" ? body.businessName.trim() : "";
      const businessCategory = typeof body.businessCategory === "string" ? body.businessCategory.trim() : "";
      if (!businessName || !businessCategory) throw new HttpError("Business name and category required", 400);
      const shopName = typeof body.shopName === "string" && body.shopName.trim() ? body.shopName.trim() : businessName;
      const description = typeof body.description === "string" && body.description ? body.description : null;
      const address = typeof body.address === "string" && body.address ? body.address : null;

      const vendor = await db.vendorProfile.create({
        data: {
          userId: session.user.id,
          businessName,
          slug: await uniqueVendorSlug(businessName),
          category: businessCategory,
          description,
          address,
          region: regionFromAddress(address),
          status: "PENDING_APPROVAL",
        },
      });
      await grantRole(session.user.id, "VENDOR");
      const shop = await db.shop.create({
        data: {
          vendorProfileId: vendor.id,
          name: shopName,
          slug: await uniqueShopSlug(shopName),
          description,
          status: "ACTIVE",
          deliveryMethods: ["VENDOR_MANAGED"],
        },
      });
      await notifyUser({
        userId: session.user.id,
        type: "APPROVAL",
        title: "Vendor application received",
        body: "Your shop is under review. You can add products once approved.",
        link: "/vendor",
      });
      return NextResponse.json({ ok: true, vendorId: vendor.id, shopId: shop.id });
    }

    if (type === "professional") {
      const existing = await db.professionalProfile.findUnique({ where: { userId: session.user.id } });
      if (existing) throw new HttpError("Professional profile already exists", 409);
      const displayName = typeof body.displayName === "string" ? body.displayName.trim() : "";
      if (!displayName) throw new HttpError("Display name required", 400);
      const avatarUrl = typeof body.avatarUrl === "string" ? body.avatarUrl : "";
      if (!avatarUrl.startsWith("data:image/jpeg;base64,") || avatarUrl.length > 420_000) {
        throw new HttpError("A valid compressed profile photo is required", 400);
      }
      const physicalAddress = typeof body.physicalAddress === "string" && body.physicalAddress ? body.physicalAddress : null;
      const experienceYears = Math.max(0, Math.round(typeof body.experienceYears === "number" ? body.experienceYears : 0));

      const pro = await db.professionalProfile.create({
        data: {
          userId: session.user.id,
          displayName,
          avatarUrl,
          slug: await uniqueProfessionalSlug(displayName),
          headline: typeof body.headline === "string" && body.headline ? body.headline : null,
          bio: typeof body.bio === "string" && body.bio ? body.bio : null,
          experienceYears,
          hourlyRateFrom: minorToMajorString(body.hourlyRateMinor),
          region: regionFromAddress(physicalAddress),
          serviceAreas: [],
          status: "PENDING_APPROVAL",
        },
      });
      await grantRole(session.user.id, "PROFESSIONAL");
      await notifyUser({
        userId: session.user.id,
        type: "APPROVAL",
        title: "Professional application received",
        body: "Your profile is under review.",
        link: "/pro",
      });
      return NextResponse.json({ ok: true, professionalId: pro.id });
    }

    throw new HttpError("type must be vendor or professional", 400);
  } catch (e) {
    return fail(e);
  }
}
