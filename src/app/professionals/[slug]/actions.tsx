"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarDays, FileText, MessageCircle } from "lucide-react";

export function BookingButtons({ serviceId, title, isCustom, loggedIn }: { serviceId: string; title: string; isCustom: boolean; loggedIn: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({ date: "", notes: "", address: "", phone: "" });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError(null);
    const res = await fetch("/api/bookings", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ serviceId, scheduledAt: form.date || null, notes: form.notes, address: form.address, contactPhone: form.phone }),
    });
    const data = await res.json();
    setBusy(false);
    if (!res.ok) { setError(data.error ?? "Failed"); return; }
    if (data.requiresQuotation) { setOpen(false); router.push("/request-quote"); return; }
    setOpen(false);
    router.push("/account");
    router.refresh();
  }

  if (isCustom) {
    return (
      <a href="/request-quote" className="btn-il btn-accent"><FileText size={15} /> Request quote</a>
    );
  }

  return (
    <>
      <button className="btn-il btn-accent" onClick={() => (loggedIn ? setOpen(true) : router.push("/login?next=/services"))}>
        <CalendarDays size={15} /> Book
      </button>
      {open && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4" onClick={() => setOpen(false)}>
          <div className="card-il p-5 w-full max-w-md" onClick={(e) => e.stopPropagation()}>
            <h3 className="font-bold text-navy-900">Book: {title}</h3>
            <p className="text-xs text-slate-500 mt-0.5">The professional will confirm before payment is taken.</p>
            <form onSubmit={submit} className="mt-3 space-y-3">
              <div>
                <label className="text-sm font-medium text-slate-700">Preferred date</label>
                <input type="date" className="input-il mt-1" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
              </div>
              <div>
                <label className="text-sm font-medium text-slate-700">Site address</label>
                <input className="input-il mt-1" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} placeholder="Street, building, area" />
              </div>
              <div>
                <label className="text-sm font-medium text-slate-700">Phone</label>
                <input className="input-il mt-1" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="+255 7xx xxx xxx" />
              </div>
              <div>
                <label className="text-sm font-medium text-slate-700">Scope / notes</label>
                <textarea className="input-il mt-1" rows={3} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
              </div>
              {error && <div className="text-sm text-red-600 bg-red-50 rounded-lg px-3 py-2">{error}</div>}
              <div className="flex gap-2 justify-end">
                <button type="button" className="btn-il btn-outline" onClick={() => setOpen(false)}>Cancel</button>
                <button className="btn-il btn-primary" disabled={busy}>{busy ? "Sending..." : "Send booking request"}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}

export function ContactProButton({ proUserId, proName, loggedIn }: { proUserId: string; proName: string; loggedIn: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  async function openChat() {
    if (!loggedIn) { router.push("/login?next=/messages"); return; }
    setBusy(true);
    const res = await fetch("/api/messages", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ toUserId: proUserId, body: `Hello ${proName}, I'd like to discuss a project.`, contextType: "SERVICE", subject: proName }),
    });
    setBusy(false);
    if (!res.ok) return;
    const data = await res.json();
    router.push(`/messages?c=${data.conversationId}`);
  }
  return (
    <button className="btn-il btn-outline w-full" onClick={openChat} disabled={busy}>
      <MessageCircle size={15} /> Message
    </button>
  );
}
