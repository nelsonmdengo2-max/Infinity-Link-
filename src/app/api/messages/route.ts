import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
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

/** Participant shape consumed by the messages page (key `fullName` preserved). */
type ParticipantJson = { id: string; fullName: string };

function participantsJson(participants: Array<{ user: { id: string; name: string } }>): ParticipantJson[] {
  return participants.map((p) => ({ id: p.user.id, fullName: p.user.name }));
}

/** GET ?conversationId= — messages of one conversation (participant only) */
export async function GET(req: NextRequest) {
  try {
    const session = await getSession();
    if (!session) throw new HttpError("Login required", 401);
    const conversationId = req.nextUrl.searchParams.get("conversationId");
    if (conversationId) {
      const part = await db.conversationParticipant.findUnique({
        where: { conversationId_userId: { conversationId, userId: session.user.id } },
        include: {
          conversation: {
            include: { participants: { include: { user: { select: { id: true, name: true } } } } },
          },
        },
      });
      if (!part) throw new HttpError("Not a participant", 403);
      const messages = await db.message.findMany({
        where: { conversationId },
        orderBy: { createdAt: "asc" },
        take: 200,
      });
      await db.conversationParticipant.update({ where: { id: part.id }, data: { lastReadAt: new Date() } });
      await db.message.updateMany({ where: { conversationId, senderId: { not: session.user.id }, readAt: null }, data: { readAt: new Date() } });
      return NextResponse.json({
        conversation: { ...part.conversation, participants: participantsJson(part.conversation.participants) },
        messages,
      });
    }
    const parts = await db.conversationParticipant.findMany({
      where: { userId: session.user.id },
      include: {
        conversation: {
          include: {
            participants: { include: { user: { select: { id: true, name: true } } } },
            messages: { orderBy: { createdAt: "desc" }, take: 1 },
          },
        },
      },
      orderBy: { conversation: { updatedAt: "desc" } },
    });
    return NextResponse.json({
      conversations: parts.map((p) => ({ ...p.conversation, participants: participantsJson(p.conversation.participants) })),
    });
  } catch (e) {
    return fail(e);
  }
}

/**
 * POST {toUserId, body, contextType?, contextId?, subject?}
 * Finds or creates the 1:1 conversation, then sends.
 */
export async function POST(req: NextRequest) {
  try {
    const session = await getSession();
    if (!session) throw new HttpError("Login required", 401);
    const payload = (await req.json()) as {
      toUserId?: string;
      body?: string;
      contextType?: string;
      contextId?: string;
      subject?: string;
    };
    const toUserId = payload.toUserId ?? "";
    const text = (payload.body ?? "").trim();
    if (!toUserId || !text) throw new HttpError("toUserId and body required", 400);
    if (toUserId === session.user.id) throw new HttpError("Cannot message yourself", 400);
    const recipient = await db.user.findUnique({ where: { id: toUserId }, select: { id: true } });
    if (!recipient) throw new HttpError("Recipient not found", 404);

    // find existing conversation between the two users
    const mine = await db.conversationParticipant.findMany({
      where: { userId: session.user.id },
      select: { conversationId: true },
    });
    const theirs = await db.conversationParticipant.findFirst({
      where: { userId: toUserId, conversationId: { in: mine.map((m) => m.conversationId) } },
    });
    let conversationId = theirs?.conversationId;
    if (!conversationId) {
      const contextSubject = [payload.contextType, payload.contextId].filter(Boolean).join(":");
      const conv = await db.conversation.create({
        data: {
          subject: payload.subject ?? (contextSubject || "Chat"),
          participants: { create: [{ userId: session.user.id }, { userId: toUserId }] },
        },
      });
      conversationId = conv.id;
    }
    const message = await db.message.create({
      data: { conversationId, senderId: session.user.id, body: text },
    });
    await db.conversation.update({ where: { id: conversationId }, data: { updatedAt: new Date() } });
    await notifyUser({
      userId: toUserId,
      type: "MESSAGE",
      title: `New message from ${session.user.name}`,
      body: text.slice(0, 80),
      link: `/messages?c=${conversationId}`,
    });
    return NextResponse.json({ ok: true, conversationId, messageId: message.id });
  } catch (e) {
    return fail(e);
  }
}
