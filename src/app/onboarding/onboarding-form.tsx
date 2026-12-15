"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

type Opt = { id: string; name: string };

export function OnboardingForm({ type, productCats, proCats, regions }: { type: "vendor" | "professional"; productCats: Opt[]; proCats: Opt[]; regions: Opt[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState(false);

  const [v, setV] = useState({
    businessName: "", businessCategory: productCats[0]?.id ?? "", shopName: "", description: "",
    contactPhone: "", contactEmail: "", address: "", regNumber: "",
    deliveryFee: "5000", freeAbove: "",
  });
  const [p, setP] = useState({ displayName: "", businessName: "", headline: "", bio: "", experienceYears: "2", hourlyRate: "", workingHours: "Mon-Sat 08:00-18:00", physicalAddress: "" });
  const [avatarUrl, setAvatarUrl] = useState("");
  const [avatarError, setAvatarError] = useState<string | null>(null);
  const [pCatIds, setPCatIds] = useState<string[]>(proCats.slice(0, 1).map((c) => c.id));
  const [regionId, setRegionId] = useState(regions[0]?.id ?? "");

  async function handleAvatar(file?: File) {
    setAvatarError(null);
    if (!file) { setAvatarUrl(""); return; }
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setAvatarError("Please choose a JPG, PNG or WEBP image.");
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      setAvatarError("Image must be smaller than 8 MB.");
      return;
    }
    const source = URL.createObjectURL(file);
    try {
      const image = new Image();
      image.src = source;
      await new Promise<void>((resolve, reject) => { image.onload = () => resolve(); image.onerror = reject; });
      const canvas = document.createElement("canvas");
      const side = Math.min(image.width, image.height);
      const sx = (image.width - side) / 2;
      const sy = (image.height - side) / 2;
      canvas.width = 420; canvas.height = 420;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Image processing is unavailable.");
      ctx.drawImage(image, sx, sy, side, side, 0, 0, 420, 420);
      const compressed = canvas.toDataURL("image/jpeg", 0.78);
      if (compressed.length > 420_000) throw new Error("Please choose a smaller image.");
      setAvatarUrl(compressed);
    } catch (err) {
      setAvatarError(err instanceof Error ? err.message : "Could not process image.");
    } finally {
      URL.revokeObjectURL(source);
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError(null);
    const payload = type === "vendor"
      ? {
          type, businessName: v.businessName, businessCategory: productCats.find((c) => c.id === v.businessCategory)?.name ?? v.businessCategory,
          shopName: v.shopName || v.businessName, description: v.description, contactPhone: v.contactPhone, contactEmail: v.contactEmail,
          address: `${v.address} — ${regions.find((r) => r.id === regionId)?.name ?? ""}`,
          regNumber: v.regNumber,
          deliveryFeeMinor: Math.round(parseFloat(v.deliveryFee || "0") * 100),
          freeDeliveryAboveMinor: v.freeAbove ? Math.round(parseFloat(v.freeAbove) * 100) : null,
        }
      : {
          type, displayName: p.displayName, businessName: p.businessName || null, headline: p.headline, bio: p.bio,
          experienceYears: parseInt(p.experienceYears || "0"),
          hourlyRateMinor: p.hourlyRate ? Math.round(parseFloat(p.hourlyRate) * 100) : null,
          workingHours: p.workingHours, physicalAddress: `${p.physicalAddress} — ${regions.find((r) => r.id === regionId)?.name ?? ""}`,
          categoryIds: pCatIds, avatarUrl,
        };
    const res = await fetch("/api/onboarding", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
    const data = await res.json();
    setBusy(false);
    if (!res.ok) { setError(data.error ?? "Submission failed"); return; }
    setOk(true);
    router.refresh();
    setTimeout(() => router.push(type === "vendor" ? "/vendor" : "/pro"), 1200);
  }

  if (ok) {
    return <div className="card-il p-8 text-center bg-teal-50 border-teal-200">
      <div className="text-3xl">✅</div>
      <div className="mt-2 font-bold text-navy-900">Application submitted!</div>
      <div className="text-sm text-slate-600 mt-1">Status: PENDING_APPROVAL — we will notify you once reviewed.</div>
    </div>;
  }

  if (type === "vendor") {
    return (
      <form onSubmit={submit} className="card-il p-5 space-y-3">
        <Row label="Business name *"><input className="input-il" required value={v.businessName} onChange={(e) => setV({ ...v, businessName: e.target.value })} placeholder="Kigamboni Glass & Aluminium Ltd" /></Row>
        <Row label="Shop name"><input className="input-il" value={v.shopName} onChange={(e) => setV({ ...v, shopName: e.target.value })} placeholder="Defaults to business name" /></Row>
        <Row label="Business category *">
          <select className="input-il" required value={v.businessCategory} onChange={(e) => setV({ ...v, businessCategory: e.target.value })}>
            {productCats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </Row>
        <Row label="Region / Country *">
          <select className="input-il" required value={regionId} onChange={(e) => setRegionId(e.target.value)}>
            {regions.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
          </select>
        </Row>
        <Row label="Business description"><textarea className="input-il" rows={3} value={v.description} onChange={(e) => setV({ ...v, description: e.target.value })} /></Row>
        <div className="grid sm:grid-cols-2 gap-3">
          <Row label="Contact phone"><input className="input-il" value={v.contactPhone} onChange={(e) => setV({ ...v, contactPhone: e.target.value })} placeholder="+255 7xx xxx xxx" /></Row>
          <Row label="Contact email"><input className="input-il" type="email" value={v.contactEmail} onChange={(e) => setV({ ...v, contactEmail: e.target.value })} /></Row>
        </div>
        <div className="grid sm:grid-cols-2 gap-3">
          <Row label="Business address"><input className="input-il" value={v.address} onChange={(e) => setV({ ...v, address: e.target.value })} /></Row>
          <Row label="Registration number (BRELA)"><input className="input-il" value={v.regNumber} onChange={(e) => setV({ ...v, regNumber: e.target.value })} /></Row>
        </div>
        <div className="grid sm:grid-cols-2 gap-3">
          <Row label="Flat delivery fee (TZS)"><input className="input-il" type="number" value={v.deliveryFee} onChange={(e) => setV({ ...v, deliveryFee: e.target.value })} /></Row>
          <Row label="Free delivery above (TZS, optional)"><input className="input-il" type="number" value={v.freeAbove} onChange={(e) => setV({ ...v, freeAbove: e.target.value })} /></Row>
        </div>
        <ErrorBox error={error} />
        <button className="btn-il btn-primary w-full py-2.5" disabled={busy}>{busy ? "Submitting..." : "Submit free vendor application"}</button>
      </form>
    );
  }

  return (
    <form onSubmit={submit} className="card-il p-5 space-y-3">
      <div className="grid sm:grid-cols-2 gap-3">
        <Row label="Display name *"><input className="input-il" required value={p.displayName} onChange={(e) => setP({ ...p, displayName: e.target.value })} placeholder="Amani Mwakasege" /></Row>
        <Row label="Business name (if any)"><input className="input-il" value={p.businessName} onChange={(e) => setP({ ...p, businessName: e.target.value })} /></Row>
      </div>
      <Row label="Professional profile photo *">
        <div className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-gradient-to-br from-slate-50 to-white p-4 sm:flex-row sm:items-center">
          <div className="flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-2xl border-2 border-white bg-slate-100 shadow-md ring-1 ring-slate-200">
            {avatarUrl ? <img src={avatarUrl} alt="Professional profile photo preview" className="h-full w-full object-cover" /> : <div className="text-3xl text-slate-300">👤</div>}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-navy-900">{avatarUrl ? "Your profile photo is ready" : "Add a clear photo of yourself"}</p>
            <p className="mt-1 text-xs leading-5 text-slate-500">Your photo will appear on your public professional profile and in professional search results so customers can recognise you.</p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <label htmlFor="professional-avatar" className="inline-flex cursor-pointer items-center justify-center rounded-xl bg-navy-900 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-navy-800">
                {avatarUrl ? "Change photo from device" : "Choose photo from device"}
              </label>
              {avatarUrl && <button type="button" onClick={() => setAvatarUrl("")} className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50">Remove</button>}
              <input id="professional-avatar" type="file" accept="image/jpeg,image/png,image/webp" required={!avatarUrl} onChange={(e) => void handleAvatar(e.target.files?.[0])} className="sr-only" />
            </div>
            <p className="mt-2 text-xs text-slate-400">JPG, PNG or WEBP · Maximum 8 MB · Cropped and compressed automatically.</p>
            {avatarError && <p className="mt-1 text-xs font-medium text-rose-600">{avatarError}</p>}
          </div>
        </div>
      </Row>
      <Row label="Headline"><input className="input-il" value={p.headline} onChange={(e) => setP({ ...p, headline: e.target.value })} placeholder="Certified glass & aluminium installer — 8 yrs" /></Row>
      <Row label="Description"><textarea className="input-il" rows={3} value={p.bio} onChange={(e) => setP({ ...p, bio: e.target.value })} /></Row>
      <Row label="Service categories (choose all that apply) *">
        <div className="flex flex-wrap gap-2">
          {proCats.map((c) => {
            const on = pCatIds.includes(c.id);
            return (
              <button type="button" key={c.id} onClick={() => setPCatIds(on ? pCatIds.filter((x) => x !== c.id) : [...pCatIds, c.id])}
                className={`chip-il border ${on ? "bg-navy-900 text-white border-navy-900" : "bg-white text-slate-600 border-slate-300"}`}>
                {c.name}
              </button>
            );
          })}
        </div>
      </Row>
      <div className="grid sm:grid-cols-2 gap-3">
        <Row label="Experience (years)"><input className="input-il" type="number" value={p.experienceYears} onChange={(e) => setP({ ...p, experienceYears: e.target.value })} /></Row>
        <Row label="Hourly rate (TZS, optional)"><input className="input-il" type="number" value={p.hourlyRate} onChange={(e) => setP({ ...p, hourlyRate: e.target.value })} /></Row>
      </div>
      <div className="grid sm:grid-cols-2 gap-3">
        <Row label="Working hours"><input className="input-il" value={p.workingHours} onChange={(e) => setP({ ...p, workingHours: e.target.value })} /></Row>
        <Row label="Region / Country *">
          <select className="input-il" required value={regionId} onChange={(e) => setRegionId(e.target.value)}>
            {regions.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
          </select>
        </Row>
      </div>
      <Row label="Physical location"><input className="input-il" value={p.physicalAddress} onChange={(e) => setP({ ...p, physicalAddress: e.target.value })} /></Row>
      <ErrorBox error={error} />
      <button className="btn-il btn-primary w-full py-2.5 inline-flex items-center justify-center gap-2" disabled={busy || !avatarUrl}>{busy ? <><span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />Submitting...</> : "Submit free professional application"}</button>
    </form>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="text-sm font-medium text-slate-700">{label}</label>
      <div className="mt-1">{children}</div>
    </div>
  );
}

function ErrorBox({ error }: { error: string | null }) {
  if (!error) return null;
  return <div className="text-sm text-red-600 bg-red-50 rounded-lg px-3 py-2">{error}</div>;
}
