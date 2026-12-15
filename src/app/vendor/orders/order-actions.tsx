"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export function FulfillButtons({ vendorOrderId, action, label }: { vendorOrderId: string; action: string; label: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  async function run() {
    setBusy(true);
    await fetch("/api/vendor/orders", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ vendorOrderId, action }) });
    setBusy(false);
    router.refresh();
  }
  return <button className="btn-il btn-primary text-xs" disabled={busy} onClick={run}>{busy ? "..." : label}</button>;
}

export function DeliveryActions({ vendorOrderId, statuses, current }: { vendorOrderId: string; statuses: readonly string[]; current: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  async function set(status: string) {
    setBusy(true);
    await fetch("/api/vendor/orders", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ vendorOrderId, action: "tracking", deliveryStatus: status }) });
    setBusy(false);
    router.refresh();
  }
  return (
    <div className="flex flex-wrap gap-1.5 items-center">
      <span className="text-xs text-slate-500 font-semibold">Delivery:</span>
      {statuses.map((s) => (
        <button key={s} disabled={busy || s === current} onClick={() => set(s)}
          className={`chip-il border ${s === current ? "bg-navy-900 text-white border-navy-900" : "bg-white border-slate-300 text-slate-600 hover:border-brand-500"}`}>
          {s.replaceAll("_", " ").toLowerCase()}
        </button>
      ))}
    </div>
  );
}
