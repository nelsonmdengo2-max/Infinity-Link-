"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export function QuoteForm({ projectRequestId }: { projectRequestId: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ amount: "", days: "", message: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError(null);
    const res = await fetch(`/api/project-requests/${projectRequestId}/quotations`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        amountMinor: Math.round(parseFloat(f.amount) * 100),
        timelineDays: f.days ? parseInt(f.days) : null,
        message: f.message || null,
      }),
    });
    const data = await res.json();
    setBusy(false);
    if (!res.ok) { setError(data.error ?? "Failed"); return; }
    setOpen(false);
    router.refresh();
  }

  if (!open) return <button className="btn-il btn-accent" onClick={() => setOpen(true)}>Submit quotation</button>;
  return (
    <form onSubmit={submit} className="grid sm:grid-cols-[1fr_1fr_2fr_auto] gap-2 items-end">
      <div>
        <label className="text-xs font-medium text-slate-600">Amount (TZS) *</label>
        <input className="input-il mt-0.5" type="number" required min={1000} value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} />
      </div>
      <div>
        <label className="text-xs font-medium text-slate-600">Timeline (days)</label>
        <input className="input-il mt-0.5" type="number" min={1} value={f.days} onChange={(e) => setF({ ...f, days: e.target.value })} />
      </div>
      <div>
        <label className="text-xs font-medium text-slate-600">Message / scope</label>
        <input className="input-il mt-0.5" value={f.message} onChange={(e) => setF({ ...f, message: e.target.value })} placeholder="Materials, labour, warranty included..." />
      </div>
      <div className="flex gap-1.5">
        <button className="btn-il btn-primary" disabled={busy}>{busy ? "..." : "Send"}</button>
        <button type="button" className="btn-il btn-outline" onClick={() => setOpen(false)}>✕</button>
      </div>
      {error && <div className="sm:col-span-4 text-sm text-red-600">{error}</div>}
    </form>
  );
}
