import "server-only";
import { redirect } from "next/navigation";
import { getSession, type SessionInfo } from "./auth";

/** Server component guard: requires an authenticated user or redirects. */
export async function requireUserPage(nextPath = "/account"): Promise<SessionInfo> {
  const session = await getSession();
  if (!session) redirect(`/login?next=${encodeURIComponent(nextPath)}`);
  return session;
}

/** Server component guard: requires one of the given roles or shows access denied. */
export async function requireRolePage(allowed: string[], nextPath = "/account"): Promise<SessionInfo> {
  const session = await requireUserPage(nextPath);
  if (!allowed.some((role) => session.roles.includes(role))) redirect("/access-denied");
  return session;
}
