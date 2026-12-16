'use client';

import { useState } from 'react';
import { createPortal } from 'react-dom';
import { Loader2 } from 'lucide-react';

/**
 * Sign-out button with instant spinner feedback: shows a full-screen overlay
 * immediately on click, then navigates to /logout (which clears the session
 * cookie and redirects home). Portal-rendered so no ancestor stacking or
 * containing-block quirks can clip the overlay.
 */
export function LogoutButton({ className, children }: { className?: string; children?: React.ReactNode }) {
  const [pending, setPending] = useState(false);

  function handleLogout() {
    if (pending) return;
    setPending(true);
    window.location.assign('/logout');
  }

  return (
    <>
      {pending &&
        createPortal(
          <div
            className="fixed inset-0 z-[9999] flex flex-col items-center justify-center gap-3 bg-white/90"
            role="status"
            aria-live="polite"
          >
            <Loader2 className="h-10 w-10 animate-spin text-brand-600" aria-hidden="true" />
            <p className="text-sm font-semibold text-slate-600">Signing out...</p>
          </div>,
          document.body,
        )}
      <button type="button" onClick={handleLogout} className={className} disabled={pending}>
        {children ?? 'Log Out'}
      </button>
    </>
  );
}
