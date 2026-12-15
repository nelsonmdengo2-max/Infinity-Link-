"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export function UserRoleButtons({ userId, currentStatus }: { userId: string; currentStatus: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const [role, setRole] = useState("MODERATOR");

  async function run(body: Record<string, unknown>) {
    setBusy(true);
    await fetch("/api/admin/users", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    setBusy(false);
    setOpen(false);
    router.refresh();
  }

  return (
    <span className="flex gap-1.5 items-center">
      <button className="btn-il btn-outline text-xs" onClick={() => setOpen(!open)}>Role…</button>
      {open && (
        <span className="flex gap-1 items-center">
          <select className="input-il !py-1 text-xs" value={role} onChange={(e) => setRole(e.target.value)}>
            {["CUSTOMER", "VENDOR", "PROFESSIONAL", "SUPER_ADMIN", "FINANCE_ADMIN", "SUPPORT_ADMIN", "MODERATOR"].map((r) => <option key={r} value={r}>{r}</option>)}
          </select>
          <button className="btn-il btn-primary text-xs" disabled={busy} onClick={() => run({ action: "assign_role", userId, role })}>Assign</button>
          <button className="btn-il btn-outline text-xs" disabled={busy} onClick={() => run({ action: "remove_role", userId, role })}>Remove</button>
        </span>
      )}
      {currentStatus === "ACTIVE" ? (
        <button className="btn-il btn-danger text-xs" disabled={busy} onClick={() => run({ action: "suspend", userId })}>Suspend</button>
      ) : (
        <button className="btn-il btn-primary text-xs" disabled={busy} onClick={() => run({ action: "activate", userId })}>Reactivate</button>
      )}
    </span>
  );
}
