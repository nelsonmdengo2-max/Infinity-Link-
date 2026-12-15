"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export function ProBookingActions({ bookingId, status }: { bookingId: string; status: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function run(action: string, extra?: Record<string, unknown>) {
    setBusy(true); setErr(null);
    const res = await fetch(`/api/bookings/${bookingId}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, ...extra }) });
    if (!res.ok) { const d = await res.json(); setErr(d.error ?? "Failed"); setBusy(false); return; }
    setBusy(false);
    router.refresh();
  }

  const btn = (action: string, label: string, cls = "btn-il btn-primary") => (
    <button className={cls} disabled={busy} onClick={() => run(action)}>{busy ? "..." : label}</button>
  );

  return (
    <div className="flex flex-wrap gap-2 items-center">
      {["PENDING", "REQUEST_RECEIVED"].includes(status) && (
        <>
          {btn("confirm", "Confirm booking")}
          {btn("reject", "Reject", "btn-il btn-danger")}
        </>
      )}
      {["CONFIRMED", "SCHEDULED"].includes(status) && btn("start", "Start job")}
      {status === "IN_PROGRESS" && btn("complete", "Mark completed")}
      {status === "CUSTOMER_CONFIRMED" && <span className="text-xs font-semibold text-teal-600">Job complete — earnings available for withdrawal</span>}
      {err && <span className="text-xs text-red-600">{err}</span>}
    </div>
  );
}
