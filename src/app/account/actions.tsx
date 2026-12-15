"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { formatMoney } from "@/lib/constants";

async function patchBooking(id: string, action: string, extra?: Record<string, unknown>) {
  const res = await fetch(`/api/bookings/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, ...extra }) });
  return res.ok ? (res.json()) : Promise.reject((await res.json()).error);
}

export function BookingActions({ bookingId, status }: { bookingId: string; status: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function run(action: string, extra?: Record<string, unknown>) {
    setBusy(true); setErr(null);
    try {
      const data = await patchBooking(bookingId, action, extra);
      if (data.redirect) { router.push(data.redirect); return; }
      router.refresh();
    } catch (e) { setErr(String(e)); }
    setBusy(false);
  }

  if (status === "PAYMENT_PENDING" || status === "ACCEPTED") {
    return (
      <div className="mt-2">
        <button className="btn-il btn-accent" disabled={busy} onClick={() => run("pay", { providerCode: "mpesa-sim" })}>Pay to confirm booking</button>
        {err && <div className="text-xs text-red-600 mt-1">{err}</div>}
      </div>
    );
  }
  if (status === "COMPLETED") {
    return (
      <div className="mt-2">
        <button className="btn-il btn-primary" disabled={busy} onClick={() => run("confirm_done")}>Confirm job done — release payment</button>
        {err && <div className="text-xs text-red-600 mt-1">{err}</div>}
      </div>
    );
  }
  if (["PENDING", "REQUEST_RECEIVED"].includes(status)) {
    return (
      <div className="mt-2">
        <button className="btn-il btn-outline" disabled={busy} onClick={() => run("cancel")}>Cancel request</button>
        {err && <div className="text-xs text-red-600 mt-1">{err}</div>}
      </div>
    );
  }
  return null;
}

export function QuotationActions({ quotationId }: { quotationId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function accept() {
    setBusy(true); setErr(null);
    const res = await fetch(`/api/quotations/${quotationId}/accept`, { method: "POST" });
    const data = await res.json();
    setBusy(false);
    if (!res.ok) { setErr(data.error ?? "Failed"); return; }
    router.refresh();
  }
  return (
    <div>
      <button className="btn-il btn-accent" disabled={busy} onClick={accept}>{busy ? "..." : "Accept"}</button>
      {err && <div className="text-xs text-red-600 mt-1">{err}</div>}
    </div>
  );
}

export function WithdrawButton({ userType, available }: { userType: "VENDOR" | "PROFESSIONAL"; available: number }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState("MOBILE_MONEY");
  const [account, setAccount] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setErr(null);
    const res = await fetch("/api/withdrawals", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        userType,
        amountMinor: Math.round(parseFloat(amount) * 100),
        method,
        destination: method === "MOBILE_MONEY" ? { phone: account } : { bank: account },
      }),
    });
    const data = await res.json();
    setBusy(false);
    if (!res.ok) { setErr(data.error ?? "Failed"); return; }
    setOpen(false);
    router.refresh();
  }

  return (
    <>
      <button className="btn-il btn-outline" onClick={() => setOpen(true)} disabled={available <= 0}>Withdraw</button>
      {open && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4" onClick={() => setOpen(false)}>
          <form className="card-il p-5 w-full max-w-sm" onClick={(e) => e.stopPropagation()} onSubmit={submit}>
            <h3 className="font-bold text-navy-900">Withdraw {userType === "VENDOR" ? "vendor" : "professional"} earnings</h3>
            <p className="text-xs text-slate-500 mt-0.5">Available: {formatMoney(available)} • min TZS 500 • 1% fee (max TZS 50)</p>
            <div className="mt-3 space-y-3">
              <div><label className="text-sm font-medium text-slate-700">Amount (TZS)</label><input className="input-il mt-1" type="number" required min={500} max={Math.floor(available / 100)} value={amount} onChange={(e) => setAmount(e.target.value)} /></div>
              <div><label className="text-sm font-medium text-slate-700">Method</label>
                <select className="input-il mt-1" value={method} onChange={(e) => setMethod(e.target.value)}>
                  <option value="MOBILE_MONEY">Mobile money</option>
                  <option value="BANK">Bank transfer</option>
                </select>
              </div>
              <div><label className="text-sm font-medium text-slate-700">{method === "MOBILE_MONEY" ? "Phone number" : "Bank account number"}</label><input className="input-il mt-1" required value={account} onChange={(e) => setAccount(e.target.value)} placeholder={method === "MOBILE_MONEY" ? "+255 7xx xxx xxx" : "CRB ID"} /></div>
              {err && <div className="text-sm text-red-600 bg-red-50 rounded-lg px-3 py-2">{err}</div>}
              <div className="flex gap-2 justify-end">
                <button type="button" className="btn-il btn-outline" onClick={() => setOpen(false)}>Cancel</button>
                <button className="btn-il btn-primary" disabled={busy}>{busy ? "..." : "Request withdrawal"}</button>
              </div>
            </div>
          </form>
        </div>
      )}
    </>
  );
}

export function ReviewButton({ targetType, targetId, orderRef, label }: { targetType: "PRODUCT" | "SHOP" | "PROFESSIONAL"; targetId: string; orderRef?: string; label: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setErr(null);
    const res = await fetch("/api/reviews", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ targetType, targetId, rating, comment, orderRef }),
    });
    const data = await res.json();
    setBusy(false);
    if (!res.ok) { setErr(data.error ?? "Failed"); return; }
    setOpen(false);
    router.refresh();
  }

  return (
    <>
      <button className="btn-il btn-outline" onClick={() => setOpen(true)}>Rate ★</button>
      {open && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4" onClick={() => setOpen(false)}>
          <form className="card-il p-5 w-full max-w-sm" onClick={(e) => e.stopPropagation()} onSubmit={submit}>
            <h3 className="font-bold text-navy-900">Review: {label}</h3>
            <div className="mt-2 flex gap-1 text-2xl">
              {[1, 2, 3, 4, 5].map((n) => (
                <button key={n} type="button" onClick={() => setRating(n)} className={n <= rating ? "text-amber-500" : "text-slate-300"}>★</button>
              ))}
            </div>
            <textarea className="input-il mt-3" rows={3} placeholder="How was the product/service?" value={comment} onChange={(e) => setComment(e.target.value)} />
            {err && <div className="text-xs text-red-600 mt-2">{err}</div>}
            <div className="mt-3 flex justify-end gap-2">
              <button type="button" className="btn-il btn-outline" onClick={() => setOpen(false)}>Cancel</button>
              <button className="btn-il btn-primary" disabled={busy}>{busy ? "..." : "Submit review"}</button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
