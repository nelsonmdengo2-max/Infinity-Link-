"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { PUBLIC_ADAPTERS } from "@/lib/payments-adapters-public";
import { CheckCircle2, XCircle, Loader2 } from "lucide-react";

export function PayClient({ intentReference, orderRef, bookingType }: { intentReference: string | null; orderRef: string; bookingType: boolean }) {
  const router = useRouter();
  const [provider, setProvider] = useState("mpesa-sim");
  const [phone, setPhone] = useState("");
  const [state, setState] = useState<"idle" | "processing" | "success" | "failed">("idle");
  const [error, setError] = useState<string | null>(null);

  const adapter = PUBLIC_ADAPTERS.find((a) => a.code === provider);
  const needsPhone = adapter?.method === "MOBILE_MONEY";

  async function pay(simulateFailure = false) {
    if (!intentReference) { setError("No payment intent — please start checkout again."); return; }
    if (needsPhone && !phone.trim()) { setError("Enter the phone number registered to your mobile money wallet."); return; }
    setState("processing");
    setError(null);
    // simulate the gateway latency + confirmation webhook
    await new Promise((r) => setTimeout(r, 1800));
    const res = await fetch("/api/payments/confirm", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        intentReference,
        providerCode: provider,
        success: !simulateFailure,
        failureReason: simulateFailure ? "Customer declined the PIN prompt" : undefined,
        eventId: `${intentReference}-${simulateFailure ? "fail" : "ok"}-${Date.now()}`,
      }),
    });
    const data = await res.json();
    if (!res.ok || !data.ok) {
      setState("failed");
      setError(data.error ?? data.message ?? "Payment failed");
      return;
    }
    setState("success");
    setTimeout(() => {
      router.push(bookingType ? "/account" : `/orders/${orderRef}`);
      router.refresh();
    }, 1500);
  }

  return (
    <div className="mt-5">
      <div className="space-y-2">
        {PUBLIC_ADAPTERS.map((p) => (
          <label key={p.code} className={`flex items-center gap-3 rounded-xl border p-3 cursor-pointer ${provider === p.code ? "border-teal-500 bg-teal-50" : "border-slate-200 bg-white"}`}>
            <input type="radio" name="provider" checked={provider === p.code} onChange={() => setProvider(p.code)} />
            <div>
              <div className="text-sm font-semibold text-navy-900">{p.name}</div>
              <div className="text-xs text-slate-500">{p.instructions}</div>
            </div>
          </label>
        ))}
      </div>

      {needsPhone && state !== "success" && (
        <div className="mt-3">
          <label className="text-sm font-medium text-slate-700">Mobile money number</label>
          <input className="input-il mt-1" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+255 7xx xxx xxx" />
        </div>
      )}

      {error && <div className="mt-3 text-sm text-red-600 bg-red-50 rounded-lg px-3 py-2">{error}</div>}

      {state === "success" ? (
        <div className="mt-4 rounded-xl bg-teal-50 border border-teal-200 p-4 text-center">
          <CheckCircle2 className="mx-auto text-teal-500" size={32} />
          <div className="mt-1 font-bold text-navy-900">Payment confirmed</div>
          <div className="text-sm text-slate-500">Ledger updated • commission recorded • you will be redirected...</div>
        </div>
      ) : (
        <div className="mt-4 flex flex-col sm:flex-row gap-2">
          <button className="btn-il btn-accent flex-1 py-3 text-base" disabled={state === "processing"} onClick={() => pay(false)}>
            {state === "processing" ? <><Loader2 className="animate-spin" size={18} /> Processing...</> : <>Confirm payment (simulate success)</>}
          </button>
          <button className="btn-il btn-outline" disabled={state === "processing"} onClick={() => pay(true)} title="Test the failure path">
            Simulate failure
          </button>
        </div>
      )}
      {state === "failed" && <div className="mt-3 text-sm text-red-600 flex items-center gap-1.5"><XCircle size={16} /> Payment was not completed. Try again.</div>}
    </div>
  );
}
