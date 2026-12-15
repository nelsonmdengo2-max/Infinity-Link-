import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { ADMIN_ROLES } from "@/lib/constants";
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

/** PATCH /api/admin/users {action, userId, role?} — user management (spec §19). */
export async function PATCH(req: NextRequest) {
  try {
    const session = await getSession();
    if (!session || !ADMIN_ROLES.some((role) => session.roles.includes(role))) {
      throw new HttpError("User management permission required", 403);
    }
    const body = (await req.json()) as { action?: string; userId?: string; role?: string };
    const { userId } = body;
    const action = body.action ?? "";
    if ((action === "assign_role" || action === "remove_role") && !session.roles.includes("SUPER_ADMIN")) {
      throw new HttpError("Only a Super Admin can change user roles", 403);
    }
    const user = await db.user.findUnique({ where: { id: userId ?? "" } });
    if (!user) throw new HttpError("User not found", 404);

    if (action === "assign_role" || action === "remove_role") {
      const roleRow = body.role ? await db.role.findUnique({ where: { name: body.role } }) : null;
      if (!roleRow) throw new HttpError("Unknown role", 400);
      if (action === "assign_role") {
        await db.userRole.upsert({
          where: { userId_roleId: { userId: user.id, roleId: roleRow.id } },
          create: { userId: user.id, roleId: roleRow.id },
          update: {},
        });
      } else {
        if (user.id === session.user.id && roleRow.name === "SUPER_ADMIN") throw new HttpError("Cannot remove own super admin role", 400);
        await db.userRole.deleteMany({ where: { userId: user.id, roleId: roleRow.id } });
      }
    } else if (action === "suspend") {
      if (user.id === session.user.id) throw new HttpError("Cannot suspend yourself", 400);
      await db.user.update({ where: { id: user.id }, data: { status: "SUSPENDED" } });
      await db.session.deleteMany({ where: { userId: user.id } });
    } else if (action === "activate") {
      await db.user.update({ where: { id: user.id }, data: { status: "ACTIVE" } });
    } else {
      throw new HttpError("Unknown action", 400);
    }
    await audit(db, {
      actorId: session.user.id,
      action: `USER_${action.toUpperCase()}`,
      entity: "User",
      entityId: user.id,
      metadata: body.role ? { role: body.role } : undefined,
    });
    return NextResponse.json({ ok: true });
  } catch (e) {
    return fail(e);
  }
}
