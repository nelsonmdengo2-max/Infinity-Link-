"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export function AddProductForm({ categories }: { categories: { id: string; name: string }[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [okMsg, setOkMsg] = useState<string | null>(null);
  const [f, setF] = useState({ name: "", description: "", categoryId: categories[0]?.id ?? "", price: "", stock: "10", unit: "piece", brand: "", specs: "", imageUrl: "" });
  const [img, setImg] = useState<string>("");

  function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || file.size > 1.2 * 1024 * 1024) return;
    const reader = new FileReader();
    reader.onload = () => setImg(String(reader.result));
    reader.readAsDataURL(file);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError(null);
    // specs as simple "key: value" lines
    const specs: Record<string, string> = {};
    f.specs.split("\n").forEach((line) => {
      const [k, ...rest] = line.split(":");
      if (k?.trim() && rest.length) specs[k.trim()] = rest.join(":").trim();
    });
    const res = await fetch("/api/products", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: f.name, description: f.description, categoryId: f.categoryId,
        priceMinor: Math.round(parseFloat(f.price) * 100),
        stockQty: parseInt(f.stock || "0"), unit: f.unit, brand: f.brand || null,
        specs: Object.keys(specs).length ? specs : null,
        imageUrl: img || f.imageUrl || null,
      }),
    });
    const data = await res.json();
    setBusy(false);
    if (!res.ok) { setError(data.error ?? "Failed"); return; }
    setOkMsg("Product submitted — status PENDING_REVIEW until an admin approves it.");
    setOpen(false);
    setImg("");
    setF({ ...f, name: "", description: "", price: "", specs: "", imageUrl: "" });
    router.refresh();
    setTimeout(() => setOkMsg(null), 5000);
  }

  return (
    <div>
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold text-navy-900">Add product</h2>
          <p className="text-xs text-slate-500">Free to list. New products go to PENDING_REVIEW for moderation.</p>
        </div>
        <button className="btn-il btn-primary" onClick={() => setOpen(!open)}>{open ? "Close" : "+ Add product"}</button>
      </div>
      {okMsg && <div className="mt-3 text-sm text-teal-700 bg-teal-50 border border-teal-200 rounded-lg px-3 py-2">{okMsg}</div>}
      {open && (
        <form onSubmit={submit} className="card-il p-4 mt-3 grid sm:grid-cols-2 gap-3">
          <div className="sm:col-span-2">
            <label className="text-sm font-medium text-slate-700">Product name *</label>
            <input className="input-il mt-1" required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="Tempered Glass 6mm — 2140×3300" />
          </div>
          <div>
            <label className="text-sm font-medium text-slate-700">Category *</label>
            <select className="input-il mt-1" required value={f.categoryId} onChange={(e) => setF({ ...f, categoryId: e.target.value })}>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
          <div>
            <label className="text-sm font-medium text-slate-700">Brand</label>
            <input className="input-il mt-1" value={f.brand} onChange={(e) => setF({ ...f, brand: e.target.value })} />
          </div>
          <div>
            <label className="text-sm font-medium text-slate-700">Price (TZS) *</label>
            <input className="input-il mt-1" type="number" required min={100} value={f.price} onChange={(e) => setF({ ...f, price: e.target.value })} />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div><label className="text-sm font-medium text-slate-700">Stock</label><input className="input-il mt-1" type="number" value={f.stock} onChange={(e) => setF({ ...f, stock: e.target.value })} /></div>
            <div><label className="text-sm font-medium text-slate-700">Unit</label><input className="input-il mt-1" value={f.unit} onChange={(e) => setF({ ...f, unit: e.target.value })} /></div>
          </div>
          <div className="sm:col-span-2">
            <label className="text-sm font-medium text-slate-700">Description</label>
            <textarea className="input-il mt-1" rows={3} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} />
          </div>
          <div className="sm:col-span-2">
            <label className="text-sm font-medium text-slate-700">Technical specs (one per line: key: value)</label>
            <textarea className="input-il mt-1" rows={2} value={f.specs} onChange={(e) => setF({ ...f, specs: e.target.value })} placeholder={"Thickness: 6mm\nSize: 2140x3300\nStandard: EN 12150"} />
          </div>
          <div className="sm:col-span-2">
            <label className="text-sm font-medium text-slate-700">Product image</label>
            <input className="input-il mt-1" type="file" accept="image/*" onChange={onFile} />
            <div className="text-xs text-slate-400 mt-1">MVP stores small images inline; production uses cloud storage.</div>
            {img && <div className="mt-2"><img src={img} alt="preview" className="w-20 h-20 rounded-lg object-cover border" /></div>}
          </div>
          {error && <div className="sm:col-span-2 text-sm text-red-600 bg-red-50 rounded-lg px-3 py-2">{error}</div>}
          <div className="sm:col-span-2">
            <button className="btn-il btn-primary w-full py-2.5" disabled={busy}>{busy ? "Submitting..." : "Submit product for review"}</button>
          </div>
        </form>
      )}
    </div>
  );
}

export function ProductRowActions({ productId, status }: { productId: string; status: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  async function archive() {
    setBusy(true);
    await fetch("/api/products", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: productId, action: "archive" }) }).catch(() => null);
    setBusy(false);
    router.refresh();
  }
  if (["ARCHIVED", "SUSPENDED"].includes(status)) return <span className="text-xs text-slate-400">—</span>;
  return <button className="btn-il btn-outline text-xs" disabled={busy} onClick={archive}>Archive</button>;
}
