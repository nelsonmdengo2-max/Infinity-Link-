import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/prisma";
import { getSession, type SessionInfo } from "@/lib/auth";
import { FINANCE_ROLES } from "@/lib/constants";
import { audit } from "@/lib/notify";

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

const VALID_SCOPES = ["GLOBAL", "PRODUCT_CATEGORY", "SERVICE_CATEGORY", "VENDOR", "PROFESSIONAL"];
const VALID_BASES = ["PRODUCT", "SERVICE"];

type RuleBody = {
  scope?: string;
  refId?: string | null;
  rate?: string | number;
  active?: boolean;
  // legacy client fields (kept for compatibility until the page is rewritten)
  basis?: string;
  categoryId?: string | null;
  vendorId?: string | null;
  professionalId?: string | null;
  rateBps?: number;
  fixedFee?: string | number | null;
  fixedFeeMinor?: number | null;
  promoLabel?: string | null;
};

function requireFinance(session: SessionInfo | null): SessionInfo {
  if (!session || !FINANCE_ROLES.some((role) => session.roles.includes(role))) {
    throw new HttpError("Commission manage permission required", 403);
  }
  return session;
}

/** Legacy scope+basis pair → new scope (CATEGORY splits by basis). */
function resolveScopeAndRefId(body: RuleBody): { scope: string; refId: string | null } {
  let scope = body.scope ?? "";
  let refId = typeof body.refId === "string" && body.refId ? body.refId : null;
  const basis = body.basis && VALID_BASES.includes(body.basis) ? body.basis : "PRODUCT";

  if (scope === "CATEGORY") scope = basis === "SERVICE" ? "SERVICE_CATEGORY" : "PRODUCT_CATEGORY";
  if (!VALID_SCOPES.includes(scope)) throw new HttpError("Invalid scope", 400);

  if (!refId) {
    if (scope === "GLOBAL") refId = basis; // GLOBAL rules carry the PRODUCT/SERVICE marker
    else if (scope === "PRODUCT_CATEGORY" || scope === "SERVICE_CATEGORY") refId = body.categoryId ?? null;
    else if (scope === "VENDOR") refId = body.vendorId ?? null;
    else if (scope === "PROFESSIONAL") refId = body.professionalId ?? null;
  }
  if (scope !== "GLOBAL" && !refId) throw new HttpError(`refId required for scope ${scope}`, 400);
  return { scope, refId };
}

/** New clients send a fraction string ("0.10"); legacy clients send basis points. */
function resolveRate(body: RuleBody): string {
  if (body.rate != null && body.rate !== "") {
    const rate = new Prisma.Decimal(body.rate.toString());
    if (rate.lte(0) || rate.gt(1)) throw new HttpError("rate must be a fraction between 0 and 1 (e.g. 0.10)", 400);
    return rate.toFixed(4);
  }
  const rateBps = body.rateBps;
  if (!rateBps || rateBps <= 0 || rateBps > 10000) throw new HttpError("rateBps must be 1..10000", 400);
  return new Prisma.Decimal(Math.round(rateBps)).div(10000).toFixed(4);
}

function resolveFixedFee(body: RuleBody): string {
  if (typeof body.fixedFee === "string" || typeof body.fixedFee === "number") {
    return new Prisma.Decimal(body.fixedFee).gte(0) ? new Prisma.Decimal(body.fixedFee).toFixed(2) : "0.00";
  }
  if (typeof body.fixedFeeMinor === "number" && body.fixedFeeMinor > 0) {
    return new Prisma.Decimal(Math.round(body.fixedFeeMinor)).div(100).toFixed(2);
  }
  return "0.00";
}

/** GET all commission rules (audit view) */
export async function GET() {
  try {
    const session = await getSession();
    requireFinance(session);
    const rules = await db.commissionRule.findMany({
      orderBy: [{ active: "desc" }, { effectiveFrom: "desc" }],
    });
    return NextResponse.json({ rules });
  } catch (e) {
    return fail(e);
  }
}

/** POST create rule {scope, refId?, rate, active?} — legacy {scope, basis, rateBps, ...} accepted. */
export async function POST(req: NextRequest) {
  try {
    const session = await getSession();
    const admin = requireFinance(session);
    const body = (await req.json()) as RuleBody;
    const { scope, refId } = resolveScopeAndRefId(body);
    const rate = resolveRate(body);
    const fixedFee = resolveFixedFee(body);
    const active = body.active ?? true;

    const rule = await db.commissionRule.create({
      data: { scope, refId, rate, fixedFee, active },
    });
    await audit(db, {
      actorId: admin.user.id,
      action: "COMMISSION_RULE_CREATED",
      entity: "CommissionRule",
      entityId: rule.id,
      metadata: { scope, refId, rate, fixedFee, active },
    });
    return NextResponse.json({ ok: true, ruleId: rule.id });
  } catch (e) {
    return fail(e);
  }
}

/** PATCH {id, rate?, active?} — deactivate/adjust; history preserved */
export async function PATCH(req: NextRequest) {
  try {
    const session = await getSession();
    const admin = requireFinance(session);
    const body = (await req.json()) as RuleBody & { id?: string; isActive?: boolean };
    const rule = await db.commissionRule.findUnique({ where: { id: body.id ?? "" } });
    if (!rule) throw new HttpError("Rule not found", 404);
    const active = body.active ?? (body.isActive != null ? body.isActive : undefined);
    const rate = body.rate != null && body.rate !== "" ? new Prisma.Decimal(body.rate.toString()).toFixed(4) : undefined;
    await db.commissionRule.update({
      where: { id: rule.id },
      data: {
        ...(active != null ? { active } : {}),
        ...(rate != null ? { rate } : {}),
      },
    });
    await audit(db, {
      actorId: admin.user.id,
      action: "COMMISSION_RULE_UPDATED",
      entity: "CommissionRule",
      entityId: rule.id,
      metadata: { active: active ?? null, rate: rate ?? null },
    });
    return NextResponse.json({ ok: true });
  } catch (e) {
    return fail(e);
  }
}
