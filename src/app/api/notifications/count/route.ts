import { NextResponse } from 'next/server';
import { db } from '@/lib/prisma';
import { getSession } from '@/lib/auth';

export async function GET() {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ count: 0 }, { status: 401 });
  }
  const count = await db.notification.count({ where: { userId: session.user.id, readAt: null } });
  return NextResponse.json({ count });
}
