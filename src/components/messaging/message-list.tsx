import Link from 'next/link';
import { db } from '@/lib/prisma';
import { formatDate } from '@/lib/utils';
import { SendMessageForm } from './message-form';

export type ConversationSummary = {
  id: string;
  subject: string;
  updatedAt: Date;
  lastMessage: { body: string; createdAt: Date; mine: boolean; senderName: string } | null;
  otherName: string;
  unread: number;
};

/** Loads conversations for a user with the other participant and last message. */
export async function loadConversations(userId: string): Promise<ConversationSummary[]> {
  const participations = await db.conversationParticipant.findMany({
    where: { userId },
    include: {
      conversation: {
        include: {
          participants: { include: { user: { select: { id: true, name: true } } } },
          messages: { orderBy: { createdAt: 'desc' }, take: 1, include: { sender: { select: { name: true } } } },
        },
      },
    },
  });

  const summaries: ConversationSummary[] = [];
  for (const p of participations) {
    const conversation = p.conversation;
    const other = conversation.participants.find((x) => x.userId !== userId);
    const last = conversation.messages[0];
    const unread = await db.message.count({
      where: {
        conversationId: conversation.id,
        senderId: { not: userId },
        readAt: null,
      },
    });
    summaries.push({
      id: conversation.id,
      subject: conversation.subject,
      updatedAt: conversation.updatedAt,
      lastMessage: last
        ? { body: last.body, createdAt: last.createdAt, mine: last.senderId === userId, senderName: last.sender?.name ?? '' }
        : null,
      otherName: other?.user.name ?? 'INFINITY LINK Support',
      unread,
    });
  }
  summaries.sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime());
  return summaries;
}

export function ConversationList({
  conversations,
  basePath,
  activeId,
}: {
  conversations: ConversationSummary[];
  basePath: string;
  activeId?: string;
}) {
  if (conversations.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center text-sm text-slate-500">
        No conversations yet. Conversations start when you contact a customer or they contact you.
      </div>
    );
  }
  return (
    <nav aria-label="Conversations" className="max-h-96 space-y-2 overflow-y-auto scrollbar-thin">
      {conversations.map((c) => (
        <Link
          key={c.id}
          href={`${basePath}/${c.id}`}
          className={`block rounded-xl border p-4 transition-colors ${
            activeId === c.id ? 'border-brand bg-brand/5' : 'border-slate-200 bg-white hover:border-brand/50'
          }`}
        >
          <div className="flex items-center justify-between gap-3">
            <p className="min-w-0 truncate text-sm font-bold text-navy">{c.subject}</p>
            {c.unread > 0 && (
              <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold text-white">
                {c.unread}
              </span>
            )}
          </div>
          <p className="mt-0.5 truncate text-xs text-slate-500">with {c.otherName}</p>
          {c.lastMessage && (
            <p className="mt-1.5 truncate text-xs text-slate-600">
              <span className={c.lastMessage.mine ? 'text-slate-400' : 'font-semibold text-slate-700'}>
                {c.lastMessage.mine ? 'You: ' : `${c.lastMessage.senderName}: `}
              </span>
              {c.lastMessage.body}
            </p>
          )}
          <p className="mt-1 text-[10px] text-slate-400">{formatDate(c.updatedAt)}</p>
        </Link>
      ))}
    </nav>
  );
}

export type ThreadMessage = { id: string; body: string; mine: boolean; senderName: string; createdAt: Date };

export function MessageThread({
  conversationId,
  messages,
  subject,
  otherName,
  backHref,
  basePath,
}: {
  conversationId: string;
  messages: ThreadMessage[];
  subject: string;
  otherName: string;
  backHref: string;
  basePath: string;
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
      <header className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
        <div className="min-w-0">
          <p className="truncate text-sm font-bold text-navy">{subject}</p>
          <p className="text-xs text-slate-500">with {otherName}</p>
        </div>
        <Link href={backHref} className="shrink-0 text-sm font-semibold text-brand hover:underline">
          All conversations
        </Link>
      </header>

      <div className="max-h-96 space-y-3 overflow-y-auto scrollbar-thin px-5 py-4">
        {messages.length === 0 ? (
          <p className="py-6 text-center text-sm text-slate-500">No messages yet. Say hello.</p>
        ) : (
          messages.map((m) => (
            <div key={m.id} className={`flex ${m.mine ? 'justify-end' : 'justify-start'}`}>
              <div
                className={`max-w-[80%] rounded-2xl px-4 py-2.5 text-sm ${
                  m.mine ? 'bg-navy text-white' : 'bg-slate-100 text-slate-800'
                }`}
              >
                {!m.mine && <p className="mb-0.5 text-[10px] font-bold uppercase tracking-wide text-slate-500">{m.senderName}</p>}
                <p className="whitespace-pre-line leading-6">{m.body}</p>
                <p className={`mt-1 text-right text-[10px] ${m.mine ? 'text-slate-300' : 'text-slate-400'}`}>
                  {new Date(m.createdAt).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
                </p>
              </div>
            </div>
          ))
        )}
      </div>

      <div className="border-t border-slate-100 px-5 py-4">
        <SendMessageForm conversationId={conversationId} />
        <p className="mt-2 text-[10px] text-slate-400">Messages are visible only to the conversation participants.{basePath ? '' : ''}</p>
      </div>
    </div>
  );
}

export async function loadThreadMessages(conversationId: string, userId: string) {
  const messages = await db.message.findMany({
    where: { conversationId },
    orderBy: { createdAt: 'asc' },
    include: { sender: { select: { name: true } } },
  });
  return messages.map((m) => ({
    id: m.id,
    body: m.body,
    mine: m.senderId === userId,
    senderName: m.sender?.name ?? 'System',
    createdAt: m.createdAt,
  }));
}

export async function markConversationRead(conversationId: string, userId: string): Promise<void> {
  await db.message.updateMany({
    where: { conversationId, senderId: { not: userId }, readAt: null },
    data: { readAt: new Date() },
  });
  await db.conversationParticipant.updateMany({
    where: { conversationId, userId },
    data: { lastReadAt: new Date() },
  });
}
