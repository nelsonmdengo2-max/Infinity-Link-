import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { FINANCE_ROLES } from "@/lib/constants";
import { vendorAvailableBalance, professionalAvailableBalance } from "@/lib/ledger";
import { formatTZS, moneyNum } from "@/lib/money";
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

/** Masks a destination identifier for storage (keeps the last 4 characters). */
function maskDestination(destination: Record<string, unknown> | null | undefined): Prisma.InputJsonValue | undefined {
  if (!destination) return undefined;
  const masked: Record<string, unknown> = { ...destination };
  for (const key of ["phone", "bank", "account"]) {
    const value = masked[key];
    if (typeof value === "string" && value.length > 4) {
      masked[key] = `••••${value.slice(-4)}`;
    }
  }
  return masked as Prisma.InputJsonValue;
}

/** GET — my payouts (vendor/pro) or all (finance admin) */
export async function GET(req: NextRequest) {
  try {
    const session = await getSession();
    if (!session) throw new HttpError("Login required", 401);
    const isFinance = FINANCE_ROLES.some((role) => session.roles.includes(role));
    if (req.nextUrl.searchParams.get("all") === "1") {
      if (!isFinance) throw new HttpError("Finance access required", 403);
      const items = await db.payout.findMany({
        orderBy: { createdAt: "desc" },
        take: 100,
      });
      return NextResponse.json({ items });
    }

    const vendor = await db.vendorProfile.findUnique({ where: { userId: session.user.id } });
    const pro = await db.professionalProfile.findUnique({ where: { userId: session.user.id } });
    const items = await db.payout.findMany({
      where: {
        OR: [
          ...(vendor ? [{ profileType: "VENDOR" as const, profileId: vendor.id }] : []),
          ...(pro ? [{ profileType: "PROFESSIONAL" as const, profileId: pro.id }] : []),
        ],
      },
      orderBy: { createdAt: "desc" },
    });
    const balances: Record<string, number> = {};
    if (vendor) balances.vendor = moneyNum(await vendorAvailableBalance(vendor.id));
    if (pro) balances.professional = moneyNum(await professionalAvailableBalance(pro.id));
    return NextResponse.json({ items, balances });
  } catch (e) {
    return fail(e);
  }
}

/**
 * POST {userType, amountMinor, method, destination:{...}}
 * Workflow (spec §15): validate balance → reserve via review states → payout.
 */
export async function POST(req: NextRequest) {
  try {
    const session = await getSession();
    if (!session) throw new HttpError("Login required", 401);
    const body = (await req.json()) as {
      userType?: string;
      amountMinor?: number;
      method?: string;
      destination?: Record<string, unknown>;
    };
    const userType = body.userType ?? "";
    if (!["VENDOR", "PROFESSIONAL"].includes(userType)) throw new HttpError("userType must be VENDOR or PROFESSIONAL", 400);
    if (!body.amountMinor || body.amountMinor <= 0) throw new HttpError("Invalid amount", 400);
    const amountMinor = Math.round(body.amountMinor);
    const amount = new Prisma.Decimal(amountMinor).div(100).toFixed(2);

    // platform settings: minimum withdrawal (stored value is minor units)
    const minSetting = await db.platformSetting.findUnique({ where: { key: "min_withdrawal_minor" } });
    const minMinor = minSetting ? (Number(minSetting.value) || 50000) : 50000; // TZS 500
    if (amountMinor < minMinor) throw new HttpError(`Minimum withdrawal is ${formatTZS(new Prisma.Decimal(minMinor).div(100))}`, 400);

    let profileId: string;
    if (userType === "VENDOR") {
      const vp = await db.vendorProfile.findUnique({ where: { userId: session.user.id } });
      if (!vp) throw new HttpError("No vendor profile", 404);
      profileId = vp.id;
    } else {
      const pp = await db.professionalProfile.findUnique({ where: { userId: session.user.id } });
      if (!pp) throw new HttpError("No professional profile", 404);
      profileId = pp.id;
    }

    const available = userType === "VENDOR" ? await vendorAvailableBalance(profileId) : await professionalAvailableBalance(profileId);
    if (new Prisma.Decimal(amount).gt(available)) {
      throw new HttpError(`Insufficient available balance (${formatTZS(Prisma.Decimal.max(available, 0))})`, 400);
    }

    const payout = await db.payout.create({
      data: {
        profileType: userType,
        profileId,
        amount,
        method: body.method ?? "MOBILE_MONEY",
        destination: maskDestination(body.destination),
        status: "REQUESTED",
      },
    });
    await notifyUser({
      userId: session.user.id,
      type: "WITHDRAWAL",
      title: "Withdrawal requested",
      body: `${formatTZS(amount)} — reference ${payout.id}.`,
      link: "/account",
    });
    return NextResponse.json({ ok: true, withdrawalId: payout.id, reference: payout.id });
  } catch (e) {
    return fail(e);
  }
}
