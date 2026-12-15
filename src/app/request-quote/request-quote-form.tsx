"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export function RequestQuoteForm({ categories, regions }: { categories: { id: string; name: string }[]; regions: { id: string; name: string }[] }) {
  const router = useRouter();
  const [form, setForm] = useState({ title: "", description: "", categoryId: categories[0]?.id ?? "", regionId: regions[0]?.id ?? "", dimensions: "", budgetMin: "", budgetMax: "" });
  const [photos, setPhotos] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);

  function onFiles(e: React.ChangeEvent<HTMLInputElement>) {
    const files = e.target.files;
    if (!files) return;
    const urls: string[] = [];
    for (const f of Array.from(files).slice(0, 4)) {
      // MVP: inline data URLs (small photos); production uses cloud storage (S3/Cloudinary)
      if (f.size > 1.5 * 1024 * 1024) continue;
      const reader = new FileReader();
      reader.onload = () => urls.push(String(reader.result));
      reader.readAsDataURL(f);
    }
    setTimeout(() => setPhotos((p) => [...p, ...urls].slice(0, 4)), 600);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError(null);
    const res = await fetch("/api/project-requests", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: form.title,
        description: form.description,
        categoryId: form.categoryId || null,
        regionId: form.regionId || null,
        dimensions: form.dimensions,
        budgetMinMinor: form.budgetMin ? Math.round(parseFloat(form.budgetMin) * 100) : null,
        budgetMaxMinor: form.budgetMax ? Math.round(parseFloat(form.budgetMax) * 100) : null,
        images: photos,
      }),
    });
    const data = await res.json();
    setBusy(false);
    if (!res.ok) { setError(data.error ?? "Failed to submit"); return; }
    setOk(data.reference);
    setTimeout(() => router.push("/account"), 1500);
  }

  if (ok) {
    return (
      <div className="card-il p-8 text-center bg-teal-50 border-teal-200">
        <div className="text-3xl">📨</div>
        <div className="mt-2 font-bold text-navy-900">Request {ok} submitted!</div>
        <div className="text-sm text-slate-600 mt-1">Matching professionals have been notified. Compare quotations in your dashboard.</div>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="card-il p-5 space-y-3">
      <div>
        <label className="text-sm font-medium text-slate-700">Project title *</label>
        <input className="input-il mt-1" required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="e.g. Install frameless shower cubicle, Mbezi" />
      </div>
      <div>
        <label className="text-sm font-medium text-slate-700">Describe the required work *</label>
        <textarea className="input-il mt-1" rows={4} required value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="What needs to be done, materials, site conditions, deadlines..." />
      </div>
      <div className="grid sm:grid-cols-2 gap-3">
        <div>
          <label className="text-sm font-medium text-slate-700">Category *</label>
          <select className="input-il mt-1" required value={form.categoryId} onChange={(e) => setForm({ ...form, categoryId: e.target.value })}>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </div>
        <div>
          <label className="text-sm font-medium text-slate-700">Location *</label>
          <select className="input-il mt-1" required value={form.regionId} onChange={(e) => setForm({ ...form, regionId: e.target.value })}>
            {regions.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
          </select>
        </div>
      </div>
      <div>
        <label className="text-sm font-medium text-slate-700">Dimensions / measurements</label>
        <input className="input-il mt-1" value={form.dimensions} onChange={(e) => setForm({ ...form, dimensions: e.target.value })} placeholder="e.g. 3.5m x 2.2m, 12 windows" />
      </div>
      <div className="grid sm:grid-cols-2 gap-3">
        <div>
          <label className="text-sm font-medium text-slate-700">Budget min (TZS, optional)</label>
          <input className="input-il mt-1" type="number" value={form.budgetMin} onChange={(e) => setForm({ ...form, budgetMin: e.target.value })} />
        </div>
        <div>
          <label className="text-sm font-medium text-slate-700">Budget max (TZS, optional)</label>
          <input className="input-il mt-1" type="number" value={form.budgetMax} onChange={(e) => setForm({ ...form, budgetMax: e.target.value })} />
        </div>
      </div>
      <div>
        <label className="text-sm font-medium text-slate-700">Site photos (up to 4, optional)</label>
        <input className="input-il mt-1" type="file" accept="image/*" multiple onChange={onFiles} />
        {photos.length > 0 && (
          <div className="flex gap-2 mt-2 flex-wrap">
            {photos.map((u, i) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={i} src={u} alt={`site photo ${i + 1}`} className="w-16 h-16 rounded-lg object-cover border" />
            ))}
          </div>
        )}
      </div>
      {error && <div className="text-sm text-red-600 bg-red-50 rounded-lg px-3 py-2">{error}</div>}
      <button className="btn-il btn-accent w-full py-3" disabled={busy}>{busy ? "Submitting..." : "Submit quotation request — free"}</button>
    </form>
  );
}
