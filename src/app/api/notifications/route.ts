import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/prisma";
import { getSession } from "@/lib/auth";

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

/** GET latest notifications */
export async function GET() {
  try {
    const session = await getSession();
    if (!session) throw new HttpError("Login required", 401);
    const items = await db.notification.findMany({ where: { userId: session.user.id }, orderBy: { createdAt: "desc" }, take: 30 });
    const unread = items.filter((n) => !n.readAt).length;
    return NextResponse.json({ items, unread });
  } catch (e) {
    return fail(e);
  }
}

/** PATCH {id?} — mark one or all read */
export async function PATCH(req: NextRequest) {
  try {
    const session = await getSession();
    if (!session) throw new HttpError("Login required", 401);
    const { id } = (await req.json()) as { id?: string };
    await db.notification.updateMany({
      where: id ? { id, userId: session.user.id } : { userId: session.user.id, readAt: null },
      data: { readAt: new Date() },
    });
    return NextResponse.json({ ok: true });
  } catch (e) {
    return fail(e);
  }
}
