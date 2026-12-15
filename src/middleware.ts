import { NextRequest, NextResponse } from 'next/server';
import { jwtVerify } from 'jose';

const SESSION_COOKIE = 'infinity_session';
const ADMIN_ROLES = ['SUPER_ADMIN', 'FINANCE_ADMIN', 'SUPPORT_ADMIN', 'MODERATOR'];

function getSecretKey(): Uint8Array {
  const secret = process.env.AUTH_SECRET;
  if (!secret || (process.env.NODE_ENV === 'production' && secret.length < 32)) {
    throw new Error('A strong AUTH_SECRET (at least 32 characters) is required.');
  }
  return new TextEncoder().encode(secret);
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const token = request.cookies.get(SESSION_COOKIE)?.value;

  let valid = false;
  let roles: string[] = [];
  if (token) {
    try {
      const { payload } = await jwtVerify(token, getSecretKey());
      valid = Boolean(payload.sub);
      roles = Array.isArray(payload.roles) ? (payload.roles as string[]) : [];
    } catch {
      valid = false;
    }
  }

  if (!valid) {
    const login = new URL('/login', request.url);
    login.searchParams.set('next', pathname);
    return NextResponse.redirect(login);
  }

  if (pathname.startsWith('/admin') && !roles.some((role) => ADMIN_ROLES.includes(role))) {
    return NextResponse.redirect(new URL('/access-denied', request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/dashboard/:path*', '/vendor/:path*', '/pro-dashboard/:path*', '/admin/:path*'],
};
