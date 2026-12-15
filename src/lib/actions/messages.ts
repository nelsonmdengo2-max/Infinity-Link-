'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { db } from '@/lib/prisma';
import { requireUser } from '@/lib/auth';
import { notify } from '@/lib/notify';

function str(formData: FormData, key: string): string {
  return String(formData.get(key) ?? '').trim();
}

async function baseForRole(roleBase: string): Promise<string> {
  return roleBase;
}

/** Lists base paths a user's messages live under, most relevant first. */
export async function messagesBasePath(): Promise<string> {
  const session = await requireUser();
  if (session.roles.includes('VENDOR')) return '/vendor/messages';
  if (session.roles.includes('PROFESSIONAL')) return '/pro-dashboard/messages';
  return '/dashboard/messages';
}

export async function sendMessageAction(formData: FormData): Promise<void> {
  const session = await requireUser();
  const conversationId = str(formData, 'conversationId');
  const body = str(formData, 'body').slice(0, 2000);
  const base = await baseForRole('x');

  if (!body) redirect(`${base}/${conversationId}?error=empty`);

  const participant = await db.conversationParticipant.findUnique({
    where: { conversationId_userId: { conversationId, userId: session.user.id } },
  });
  if (!participant) redirect(base);

  const others = await db.conversationParticipant.findMany({
    where: { conversationId, userId: { not: session.user.id } },
    include: { conversation: { select: { subject: true } } },
  });

  await db.$transaction(async (tx) => {
    await tx.message.create({
      data: { conversationId, senderId: session.user.id, body },
    });
    await tx.conversation.update({ where: { id: conversationId }, data: { updatedAt: new Date() } });
    await tx.conversationParticipant.update({
      where: { conversationId_userId: { conversationId, userId: session.user.id } },
      data: { lastReadAt: new Date() },
    });
    for (const other of others) {
      await notify(tx, {
        userId: other.userId,
        type: 'MESSAGE',
        title: `New message: ${other.conversation.subject}`,
        body: body.slice(0, 140),
        link: '/dashboard/messages',
      });
    }
  });

  revalidatePath(`${base}/${conversationId}`);
  redirect(`${base}/${conversationId}`);
}

/** Opens (or finds) a 1:1 conversation between the current user and another user. */
export async function startConversationAction(formData: FormData): Promise<void> {
  const session = await requireUser();
  const otherUserId = str(formData, 'userId');
  const subject = str(formData, 'subject').slice(0, 120) || 'Direct message';
  const base = await baseForRole('x');

  if (!otherUserId || otherUserId === session.user.id) redirect(base);

  // Find an existing conversation with exactly the two participants.
  const mine = await db.conversationParticipant.findMany({
    where: { userId: session.user.id },
    select: { conversationId: true },
  });
  const theirs = await db.conversationParticipant.findMany({
    where: { userId: otherUserId },
    select: { conversationId: true },
  });
  const mineSet = new Set(mine.map((m) => m.conversationId));
  const shared = theirs.find((t) => mineSet.has(t.conversationId));

  let conversationId: string;
  if (shared) {
    conversationId = shared.conversationId;
    await db.conversation.update({ where: { id: conversationId }, data: { subject } });
  } else {
    const conversation = await db.conversation.create({
      data: {
        subject,
        participants: {
          create: [{ userId: session.user.id }, { userId: otherUserId }],
        },
      },
    });
    conversationId = conversation.id;
  }

  revalidatePath(base);
  redirect(`${base}/${conversationId}`);
}
