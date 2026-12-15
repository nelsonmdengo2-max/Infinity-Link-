import { db } from '@/lib/prisma';
import type { Prisma } from '@prisma/client';

type Client = Prisma.TransactionClient | typeof db;

/** Creates an in-app notification for a user. Safe to call inside transactions. */
export async function notify(
  client: Client,
  data: { userId: string; type: string; title: string; body?: string; link?: string },
): Promise<void> {
  await client.notification.create({
    data: {
      userId: data.userId,
      type: data.type,
      title: data.title,
      body: data.body,
      link: data.link,
    },
  });
}

/** Convenience wrapper using the global db client. */
export async function notifyUser(data: { userId: string; type: string; title: string; body?: string; link?: string }): Promise<void> {
  return notify(db, data);
}

/** Records an entry in the admin audit log. */
export async function audit(
  client: Client,
  data: { actorId: string | null; action: string; entity: string; entityId?: string | null; metadata?: Record<string, unknown> },
): Promise<void> {
  await client.auditLog.create({
    data: {
      actorId: data.actorId,
      action: data.action,
      entity: data.entity,
      entityId: data.entityId,
      metadata: data.metadata ? (data.metadata as Prisma.InputJsonValue) : undefined,
    },
  });
}
