"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Send } from "lucide-react";

type Conversation = {
  id: string; subject: string | null; lastMessageAt: string;
  participants: { user: { id: string; fullName: string } }[];
  messages?: { body: string }[];
};

export default function MessagesPage() {
  const sp = useSearchParams();
  const active = sp.get("c");
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [thread, setThread] = useState<{ conversation: Conversation; messages: { id: string; senderId: string; body: string; createdAt: string }[] } | null>(null);
  const [body, setBody] = useState("");
  const [meId, setMeId] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  const loadThread = useCallback(async (cid: string) => {
    const res = await fetch(`/api/messages?conversationId=${cid}`);
    if (res.ok) setThread(await res.json());
  }, []);

  useEffect(() => {
    fetch("/api/auth").then((r) => r.json()).then((d) => setMeId(d.user?.id ?? null));
    fetch("/api/messages").then((r) => r.json()).then((d) => setConversations(d.conversations ?? []));
  }, []);
  useEffect(() => {
    if (!active) return;
    // Defer the initial fetch callback so state updates happen after the effect commits.
    const initial = window.setTimeout(() => { void loadThread(active); }, 0);
    const t = window.setInterval(() => { void loadThread(active); }, 5000);
    return () => {
      window.clearTimeout(initial);
      window.clearInterval(t);
    };
  }, [active, loadThread]);
  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth" }); }, [thread?.messages.length]);

  async function sendToExisting(e: React.FormEvent) {
    e.preventDefault();
    if (!body.trim() || !thread) return;
    const other = thread.conversation.participants.find((p) => p.user.id !== meId);
    if (!other) return;
    await fetch("/api/messages", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ toUserId: other.user.id, body }) });
    setBody("");
    loadThread(thread.conversation.id);
  }

  const otherOf = (c: Conversation) => c.participants.find((p) => p.user.id !== meId)?.user.fullName ?? "Chat";

  return (
    <div className="container-il py-6">
      <h1 className="text-xl font-bold text-navy-900 mb-4">Messages</h1>
      <div className="lg:grid lg:grid-cols-[280px_1fr] gap-4">
        <div className="card-il divide-y divide-slate-100 mb-3 lg:mb-0 max-h-[480px] overflow-y-auto">
          {conversations.length === 0 && <div className="p-4 text-sm text-slate-500">No conversations yet. Use “Chat” on a product or “Message” on a professional profile.</div>}
          {conversations.map((c) => (
            <a key={c.id} href={`/messages?c=${c.id}`} className={`block px-4 py-3 hover:bg-brand-50 ${active === c.id ? "bg-brand-50" : ""}`}>
              <div className="text-sm font-semibold text-navy-900">{otherOf(c)}</div>
              <div className="text-xs text-slate-500 truncate">{c.subject ?? c.messages?.[0]?.body ?? ""}</div>
            </a>
          ))}
        </div>
        <div className="card-il flex flex-col min-h-[420px]">
          {!thread || thread.conversation.id !== active ? (
            <div className="p-6 text-sm text-slate-500 m-auto">Select a conversation to read and reply.</div>
          ) : (
            <>
              <div className="px-4 py-2.5 bg-navy-900 text-white font-semibold text-sm sticky top-0">
                {otherOf(thread.conversation)}{thread.conversation.subject ? ` — ${thread.conversation.subject}` : ""}
              </div>
              <div className="flex-1 overflow-y-auto p-4 space-y-2">
                {thread.messages.map((m) => {
                  const mine = m.senderId === meId;
                  return (
                    <div key={m.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
                      <div className={`max-w-[75%] rounded-2xl px-3.5 py-2 text-sm ${mine ? "bg-navy-900 text-white rounded-br-sm" : "bg-slate-100 text-ink rounded-bl-sm"}`}>
                        {m.body}
                        <div className={`text-[10px] mt-0.5 ${mine ? "text-white/60" : "text-slate-400"}`}>{new Date(m.createdAt).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}</div>
                      </div>
                    </div>
                  );
                })}
                <div ref={endRef} />
              </div>
              <form onSubmit={sendToExisting} className="p-3 border-t border-slate-100 flex gap-2">
                <input className="input-il flex-1" placeholder="Type a message…" value={body} onChange={(e) => setBody(e.target.value)} />
                <button className="btn-il btn-primary px-3" aria-label="Send"><Send size={16} /></button>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
