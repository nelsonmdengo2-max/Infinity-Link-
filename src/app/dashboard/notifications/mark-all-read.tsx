'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

export function MarkAllReadButton({ hasUnread }: { hasUnread: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function markAll() {
    setBusy(true);
    await fetch('/api/notifications', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({}) });
    setBusy(false);
    router.refresh();
  }

  if (!hasUnread) return <span className="text-sm text-slate-400">All caught up ✓</span>;
  return (
    <button className="btn-il btn-outline px-3 py-1.5 text-sm" disabled={busy} onClick={markAll}>
      {busy ? '…' : 'Mark all as read'}
    </button>
  );
}
