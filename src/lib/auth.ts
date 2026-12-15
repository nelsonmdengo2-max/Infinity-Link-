import { SignJWT, jwtVerify } from 'jose';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { cache } from 'react';
import { db } from '@/lib/prisma';
import { ADMIN_ROLES, FINANCE_ROLES } from '@/lib/constants';

export const SESSION_COOKIE = 'infinity_session';
const ONE_WEEK_SECONDS = 60 * 60 * 24 * 7;

function getSecretKey(): Uint8Array {
  const secret = process.env.AUTH_SECRET;
  if (!secret) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('AUTH_SECRET must be configured in production.');
    }
    return new TextEncoder().encode('local-only-infinity-link-development-secret');
  }
  if (process.env.NODE_ENV === 'production' && secret.length < 32) {
    throw new Error('AUTH_SECRET must contain at least 32 characters in production.');
  }
  return new TextEncoder().encode(secret);
}

export type SessionInfo = {
  user: {
    id: string;
    email: string;
    name: string;
    phone: string | null;
    status: string;
  };
  roles: string[];
  vendorProfile: {
    id: string;
    businessName: string;
    slug: string;
    status: string;
    verified: boolean;
    userId: string;
  } | null;
  professionalProfile: {
    id: string;
    displayName: string;
    slug: string;
    status: string;
    verified: boolean;
    userId: string;
  } | null;
};

export async function createSessionCookie(userId: string, roles: string[]): Promise<void> {
  const token = await new SignJWT({ roles })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(userId)
    .setIssuedAt()
    .setExpirationTime('7d')
    .sign(getSecretKey());
  const store = await cookies();
  store.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: ONE_WEEK_SECONDS,
  });
}

export async function clearSessionCookie(): Promise<void> {
  const store = await cookies();
  store.delete(SESSION_COOKIE);
}

async function readTokenPayload(): Promise<{ userId: string; roles: string[] } | null> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, getSecretKey());
    const userId = typeof payload.sub === 'string' ? payload.sub : '';
    const roles = Array.isArray(payload.roles) ? (payload.roles as string[]) : [];
    if (!userId) return null;
    return { userId, roles };
  } catch {
    return null;
  }
}

/** Session for the current request; cached per request via React cache(). */
export const getSession = cache(async (): Promise<SessionInfo | null> => {
  const payload = await readTokenPayload();
  if (!payload) return null;
  const user = await db.user.findUnique({
    where: { id: payload.userId },
    include: {
      roles: { include: { role: true } },
      vendorProfile: true,
      professionalProfile: true,
    },
  });
  if (!user || user.status !== 'ACTIVE') return null;
  return {
    user: { id: user.id, email: user.email, name: user.name, phone: user.phone, status: user.status },
    roles: user.roles.map((r) => r.role.name),
    vendorProfile: user.vendorProfile
      ? {
          id: user.vendorProfile.id,
          businessName: user.vendorProfile.businessName,
          slug: user.vendorProfile.slug,
          status: user.vendorProfile.status,
          verified: user.vendorProfile.verified,
          userId: user.vendorProfile.userId,
        }
      : null,
    professionalProfile: user.professionalProfile
      ? {
          id: user.professionalProfile.id,
          displayName: user.professionalProfile.displayName,
          slug: user.professionalProfile.slug,
          status: user.professionalProfile.status,
          verified: user.professionalProfile.verified,
          userId: user.professionalProfile.userId,
        }
      : null,
  };
});

export async function requireUser(nextPath?: string): Promise<SessionInfo> {
  const session = await getSession();
  if (!session) {
    redirect(nextPath ? `/login?next=${encodeURIComponent(nextPath)}` : '/login');
  }
  return session;
}

export async function requireRole(allowed: string[], nextPath?: string): Promise<SessionInfo> {
  const session = await requireUser(nextPath);
  if (!allowed.some((role) => session.roles.includes(role))) {
    redirect('/access-denied');
  }
  return session;
}

export async function requireAdmin(nextPath?: string): Promise<SessionInfo> {
  return requireRole(ADMIN_ROLES, nextPath);
}

export async function requireFinanceAdmin(nextPath?: string): Promise<SessionInfo> {
  return requireRole(FINANCE_ROLES, nextPath);
}

/** Returns the approved VendorProfile for the current user, or redirects appropriately. */
export async function requireApprovedVendor(nextPath?: string): Promise<NonNullable<SessionInfo['vendorProfile']>> {
  const session = await requireRole(['VENDOR'], nextPath);
  if (!session.vendorProfile || session.vendorProfile.status !== 'APPROVED') {
    redirect('/vendor');
  }
  return session.vendorProfile;
}

/** Returns the approved ProfessionalProfile for the current user, or redirects appropriately. */
export async function requireApprovedProfessional(nextPath?: string): Promise<NonNullable<SessionInfo['professionalProfile']>> {
  const session = await requireRole(['PROFESSIONAL'], nextPath);
  if (!session.professionalProfile || session.professionalProfile.status !== 'APPROVED') {
    redirect('/pro');
  }
  return session.professionalProfile;
}
