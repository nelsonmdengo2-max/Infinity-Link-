import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { db } from "@/lib/prisma";
import { getSession, createSessionCookie, clearSessionCookie } from "@/lib/auth";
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

/** GET current session user */
export async function GET() {
  try {
    const session = await getSession();
    return NextResponse.json({
      user: session ? { id: session.user.id, email: session.user.email, name: session.user.name, phone: session.user.phone } : null,
    });
  } catch (e) {
    return fail(e);
  }
}

async function roleIdFor(name: string): Promise<string> {
  const role = await db.role.upsert({
    where: { name },
    create: { name, permissions: [] },
    update: {},
  });
  return role.id;
}

/** POST {action: "register" | "login" | "logout", ...} */
export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as Record<string, unknown>;
    const action = typeof body.action === "string" ? body.action : "";

    if (action === "register") {
      const fullName = typeof body.fullName === "string" ? body.fullName.trim() : "";
      const email = typeof body.email === "string" ? body.email.toLowerCase().trim() : "";
      const phone = typeof body.phone === "string" && body.phone ? body.phone : null;
      const password = typeof body.password === "string" ? body.password : "";
      if (!fullName || !email || !password) throw new HttpError("Missing required fields", 400);
      if (password.length < 8) throw new HttpError("Password must be at least 8 characters", 400);
      const exists = await db.user.findUnique({ where: { email } });
      if (exists) throw new HttpError("An account with this email already exists", 409);
      const roleId = await roleIdFor("CUSTOMER");
      const user = await db.user.create({
        data: {
          name: fullName,
          email,
          phone,
          passwordHash: await bcrypt.hash(password, 10),
          emailVerified: true, // MVP: SMTP stubbed; verification workflow ready
          roles: { create: { roleId } },
        },
      });
      await createSessionCookie(user.id, ["CUSTOMER"]);
      await notifyUser({
        userId: user.id,
        type: "APPROVAL",
        title: "Welcome to Infinity Link",
        body: "Your free account is ready. Shop products or book professionals.",
        link: "/account",
      });
      return NextResponse.json({ ok: true, userId: user.id });
    }

    if (action === "login") {
      const email = typeof body.email === "string" ? body.email.toLowerCase().trim() : "";
      const password = typeof body.password === "string" ? body.password : "";
      const user = await db.user.findUnique({
        where: { email },
        include: { roles: { include: { role: true } } },
      });
      if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
        throw new HttpError("Invalid email or password", 401);
      }
      if (user.status !== "ACTIVE") throw new HttpError("Account suspended — contact support", 403);
      const roles = user.roles.map((r) => r.role.name);
      await createSessionCookie(user.id, roles);
      return NextResponse.json({ ok: true, roles });
    }

    if (action === "logout") {
      await clearSessionCookie();
      return NextResponse.json({ ok: true });
    }

    throw new HttpError("Unknown action", 400);
  } catch (e) {
    return fail(e);
  }
}
