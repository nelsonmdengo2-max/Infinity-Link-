"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export function ApprovalButtons({ type, id }: { type: "vendor" | "professional" | "product" | "shop"; id: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  async function run(action: string) {
    setBusy(true);
    await fetch("/api/admin/approvals", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ type, id, action }) });
    setBusy(false);
    router.refresh();
  }
  const approveLabel = type === "product" ? "Publish" : "Approve";
  return (
    <span className="flex gap-1.5">
      <button className="btn-il btn-primary text-xs" disabled={busy} onClick={() => run("approve")}>{approveLabel}</button>
      <button className="btn-il btn-danger text-xs" disabled={busy} onClick={() => run("reject")}>Reject</button>
    </span>
  );
}
