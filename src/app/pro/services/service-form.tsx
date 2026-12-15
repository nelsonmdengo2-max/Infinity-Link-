"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export function AddServiceForm({ categories }: { categories: { id: string; name: string }[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [f, setF] = useState({
    title: "", description: "", categoryId: categories[0]?.id ?? "",
    pricingMethod: "FIXED", price: "", duration: "2-4 hours", location: "ON_SITE",
  });

  const priceLabel: Record<string, string> = {
    FIXED: "Fixed price (TZS)", STARTING_FROM: "Starting from (TZS)", HOURLY: "Hourly rate (TZS)", PER_SQM: "Price per m² (TZS)", CUSTOM_QUOTATION: "Minimum price (TZS)",
  };

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError(null);
    const res = await fetch("/api/pro/services", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: f.title, description: f.description, categoryId: f.categoryId,
        pricingMethod: f.pricingMethod,
        basePriceMinor: Math.round(parseFloat(f.price || "0") * 100),
        estimatedDuration: f.duration || null,
        serviceLocation: f.location,
      }),
    });
    const data = await res.json();
    setBusy(false);
    if (!res.ok) { setError(data.error ?? "Failed"); return; }
    setOpen(false);
    setF({ ...f, title: "", description: "", price: "" });
    router.refresh();
  }

  return (
    <div>
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold text-navy-900">Publish a service</h2>
          <p className="text-xs text-slate-500">Free to list. New services go to PENDING_REVIEW for moderation. 15% commission applies on paid bookings.</p>
        </div>
        <button className="btn-il btn-primary" onClick={() => setOpen(!open)}>{open ? "Close" : "+ Add service"}</button>
      </div>
      {open && (
        <form onSubmit={submit} className="card-il p-4 mt-3 grid sm:grid-cols-2 gap-3">
          <div className="sm:col-span-2">
            <label className="text-sm font-medium text-slate-700">Service title *</label>
            <input className="input-il mt-1" required value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="Frameless shower cubicle installation" />
          </div>
          <div>
            <label className="text-sm font-medium text-slate-700">Category *</label>
            <select className="input-il mt-1" required value={f.categoryId} onChange={(e) => setF({ ...f, categoryId: e.target.value })}>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
          <div>
            <label className="text-sm font-medium text-slate-700">Pricing method *</label>
            <select className="input-il mt-1" value={f.pricingMethod} onChange={(e) => setF({ ...f, pricingMethod: e.target.value })}>
              <option value="FIXED">Fixed price</option>
              <option value="STARTING_FROM">Starting from</option>
              <option value="HOURLY">Hourly</option>
              <option value="PER_SQM">Per square meter</option>
              <option value="CUSTOM_QUOTATION">Custom quotation</option>
            </select>
          </div>
          <div>
            <label className="text-sm font-medium text-slate-700">{priceLabel[f.pricingMethod]} *</label>
            <input className="input-il mt-1" type="number" required min={0} value={f.price} onChange={(e) => setF({ ...f, price: e.target.value })} />
          </div>
          <div>
            <label className="text-sm font-medium text-slate-700">Estimated duration</label>
            <input className="input-il mt-1" value={f.duration} onChange={(e) => setF({ ...f, duration: e.target.value })} />
          </div>
          <div className="sm:col-span-2">
            <label className="text-sm font-medium text-slate-700">Service location</label>
            <select className="input-il mt-1" value={f.location} onChange={(e) => setF({ ...f, location: e.target.value })}>
              <option value="ON_SITE">On site (customer location)</option>
              <option value="IN_SHOP">In shop / workshop</option>
              <option value="BOTH">Both</option>
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="text-sm font-medium text-slate-700">Description *</label>
            <textarea className="input-il mt-1" rows={3} required value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} placeholder="What's included, materials, warranty..." />
          </div>
          {error && <div className="sm:col-span-2 text-sm text-red-600 bg-red-50 rounded-lg px-3 py-2">{error}</div>}
          <div className="sm:col-span-2">
            <button className="btn-il btn-primary w-full py-2.5" disabled={busy}>{busy ? "Submitting..." : "Submit service for review"}</button>
          </div>
        </form>
      )}
    </div>
  );
}

export function ServiceRowActions({ serviceId, status }: { serviceId: string; status: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  async function run(action: string) {
    setBusy(true);
    await fetch("/api/pro/services", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: serviceId, action }) });
    setBusy(false);
    router.refresh();
  }
  if (["ARCHIVED", "SUSPENDED"].includes(status)) return null;
  return <button className="btn-il btn-outline text-xs" disabled={busy} onClick={() => run("archive")}>Archive</button>;
}
