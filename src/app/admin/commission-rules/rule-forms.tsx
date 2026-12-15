"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

type Opt = { id: string; name: string };

export function RuleForm({ vendors, pros, categories, serviceCategories }: { vendors: Opt[]; pros: Opt[]; categories: Opt[]; serviceCategories: Opt[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [f, setF] = useState({ scope: "GLOBAL", basis: "PRODUCT", categoryId: "", serviceCategoryId: "", vendorId: "", professionalId: "", ratePct: "10" });

  function resolveRefId(): string | null {
    if (f.scope === "GLOBAL") return f.basis;
    if (f.scope === "PRODUCT_CATEGORY") return f.categoryId || null;
    if (f.scope === "SERVICE_CATEGORY") return f.serviceCategoryId || null;
    if (f.scope === "VENDOR") return f.vendorId || null;
    if (f.scope === "PROFESSIONAL") return f.professionalId || null;
    return null;
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError(null);
    const refId = resolveRefId();
    if (f.scope !== "GLOBAL" && !refId) { setError("Select a target for this scope."); setBusy(false); return; }
    const res = await fetch("/api/admin/commission-rules", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        scope: f.scope,
        refId,
        rate: (parseFloat(f.ratePct) / 100).toFixed(4),
        active: true,
      }),
    });
    const data = await res.json();
    setBusy(false);
    if (!res.ok) { setError(data.error ?? "Failed"); return; }
    setOpen(false);
    router.refresh();
  }

  return (
    <div>
      <button className="btn-il btn-primary" onClick={() => setOpen(!open)}>{open ? "Close" : "+ New commission rule"}</button>
      {open && (
        <form onSubmit={submit} className="card-il p-4 mt-3 grid sm:grid-cols-3 gap-3">
          <div>
            <label className="text-sm font-medium text-slate-700">Scope</label>
            <select className="input-il mt-1" value={f.scope} onChange={(e) => setF({ ...f, scope: e.target.value })}>
              <option value="GLOBAL">Global default</option>
              <option value="PRODUCT_CATEGORY">Product category</option>
              <option value="SERVICE_CATEGORY">Service category</option>
              <option value="VENDOR">Individual vendor</option>
              <option value="PROFESSIONAL">Individual professional</option>
            </select>
          </div>
          {f.scope === "GLOBAL" && (
            <div>
              <label className="text-sm font-medium text-slate-700">Basis</label>
              <select className="input-il mt-1" value={f.basis} onChange={(e) => setF({ ...f, basis: e.target.value })}>
                <option value="PRODUCT">Product sales</option>
                <option value="SERVICE">Professional services</option>
              </select>
            </div>
          )}
          <div>
            <label className="text-sm font-medium text-slate-700">Rate (%)</label>
            <input className="input-il mt-1" type="number" required min={0.5} max={100} step={0.5} value={f.ratePct} onChange={(e) => setF({ ...f, ratePct: e.target.value })} />
          </div>
          {f.scope === "PRODUCT_CATEGORY" && (
            <div className="sm:col-span-3">
              <label className="text-sm font-medium text-slate-700">Product category</label>
              <select className="input-il mt-1" required value={f.categoryId} onChange={(e) => setF({ ...f, categoryId: e.target.value })}>
                <option value="">Select category…</option>
                {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
          )}
          {f.scope === "SERVICE_CATEGORY" && (
            <div className="sm:col-span-3">
              <label className="text-sm font-medium text-slate-700">Service category</label>
              <select className="input-il mt-1" required value={f.serviceCategoryId} onChange={(e) => setF({ ...f, serviceCategoryId: e.target.value })}>
                <option value="">Select category…</option>
                {serviceCategories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
          )}
          {f.scope === "VENDOR" && (
            <div className="sm:col-span-3">
              <label className="text-sm font-medium text-slate-700">Vendor</label>
              <select className="input-il mt-1" required value={f.vendorId} onChange={(e) => setF({ ...f, vendorId: e.target.value })}>
                <option value="">Select vendor…</option>
                {vendors.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
              </select>
            </div>
          )}
          {f.scope === "PROFESSIONAL" && (
            <div className="sm:col-span-3">
              <label className="text-sm font-medium text-slate-700">Professional</label>
              <select className="input-il mt-1" required value={f.professionalId} onChange={(e) => setF({ ...f, professionalId: e.target.value })}>
                <option value="">Select professional…</option>
                {pros.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </div>
          )}
          {error && <div className="sm:col-span-3 text-sm text-red-600 bg-red-50 rounded-lg px-3 py-2">{error}</div>}
          <div className="sm:col-span-3">
            <button className="btn-il btn-primary w-full" disabled={busy}>{busy ? "Saving..." : "Create rule"}</button>
          </div>
        </form>
      )}
    </div>
  );
}

export function RuleActions({ ruleId, active }: { ruleId: string; active: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  async function toggle() {
    setBusy(true);
    await fetch("/api/admin/commission-rules", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: ruleId, active: !active }) });
    setBusy(false);
    router.refresh();
  }
  return <button className="btn-il btn-outline text-xs" disabled={busy} onClick={toggle}>{active ? "Deactivate" : "Activate"}</button>;
}
