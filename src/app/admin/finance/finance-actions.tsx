"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export function WithdrawalActions({ withdrawalId, status }: { withdrawalId: string; status: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function run(action: string) {
    setBusy(true);
    await fetch(`/api/withdrawals/${withdrawalId}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action }) });
    setBusy(false);
    router.refresh();
  }

  const steps: Record<string, { label: string; action: string }[]> = {
    REQUESTED: [{ label: "Review", action: "review" }, { label: "Approve", action: "approve" }, { label: "Reject", action: "reject" }],
    UNDER_REVIEW: [{ label: "Approve", action: "approve" }, { label: "Reject", action: "reject" }],
    APPROVED: [{ label: "Mark paid", action: "mark_paid" }],
    PROCESSING: [{ label: "Mark paid", action: "mark_paid" }],
  };
  const actions = steps[status] ?? [];

  return (
    <span className="flex gap-1.5">
      {actions.map((a) => (
        <button key={a.action} className={`btn-il text-xs ${a.action === "reject" ? "btn-danger" : "btn-primary"}`} disabled={busy} onClick={() => run(a.action)}>
          {busy ? "…" : a.label}
        </button>
      ))}
      {actions.length === 0 && <span className="text-xs text-slate-400">—</span>}
    </span>
  );
}

export function LedgerView() {
  return null;
}
