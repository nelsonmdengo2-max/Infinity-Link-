'use client';

import { useRef, useState, type ChangeEvent } from 'react';
import { useRouter } from 'next/navigation';
import { Camera, Loader2, Trash2 } from 'lucide-react';

/**
 * Lets a professional pick a photo from their phone/computer gallery,
 * downscales + center-crops it to a 512px JPEG locally (fast upload even on
 * mobile data) and saves it to their profile via /api/pro/avatar.
 */
export function AvatarUploader({ avatarUrl, displayName }: { avatarUrl: string | null; displayName: string }) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(avatarUrl);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);

  async function onPick(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = ''; // allow re-picking the same file
    if (!file) return;
    setMessage(null);

    if (!file.type.startsWith('image/')) {
      setMessage({ kind: 'error', text: 'Please choose an image file (JPG, PNG or WebP).' });
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      setMessage({ kind: 'error', text: 'That photo is very large. Please pick one under 15MB.' });
      return;
    }

    setBusy(true);
    try {
      const dataUrl = await resizeToSquareJpeg(file, 512, 0.85);
      const res = await fetch('/api/pro/avatar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ image: dataUrl }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(data.error ?? 'Upload failed. Please try again.');
      setPreview(dataUrl);
      setMessage({ kind: 'ok', text: 'Profile photo updated. It now shows on your public profile.' });
      router.refresh();
    } catch (err) {
      setMessage({ kind: 'error', text: err instanceof Error ? err.message : 'Upload failed. Please try again.' });
    } finally {
      setBusy(false);
    }
  }

  async function removePhoto() {
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch('/api/pro/avatar', { method: 'DELETE' });
      if (!res.ok) throw new Error('Could not remove the photo.');
      setPreview(null);
      router.refresh();
    } catch (err) {
      setMessage({ kind: 'error', text: err instanceof Error ? err.message : 'Could not remove the photo.' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-4">
      <div className="relative">
        <span className="flex h-24 w-24 items-center justify-center overflow-hidden rounded-2xl border-2 border-teal-100 bg-slate-100 text-2xl font-bold text-slate-400">
          {preview ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={preview} alt={`${displayName} profile photo`} className="h-full w-full object-cover" />
          ) : (
            displayName.charAt(0).toUpperCase()
          )}
        </span>
        {busy && (
          <span className="absolute inset-0 flex items-center justify-center rounded-2xl bg-navy-950/50" aria-hidden="true">
            <Loader2 className="h-6 w-6 animate-spin text-white" />
          </span>
        )}
      </div>

      <div className="min-w-0 flex-1 space-y-2">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            disabled={busy}
            className="btn-il btn-primary inline-flex items-center gap-2"
          >
            <Camera className="h-4 w-4" aria-hidden="true" />
            {preview ? 'Change photo' : 'Upload photo'}
          </button>
          {preview && (
            <button
              type="button"
              onClick={removePhoto}
              disabled={busy}
              className="btn-il btn-outline inline-flex items-center gap-2 !border-rose-200 !text-rose-600"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              Remove
            </button>
          )}
        </div>
        <p className="text-xs text-slate-500">
          Pick a clear photo of you (JPG, PNG or WebP). It appears on the professionals page, your public profile and bookings.
        </p>
        {message && (
          <p
            className={`rounded-lg border px-3 py-2 text-xs font-medium ${
              message.kind === 'ok' ? 'border-teal-200 bg-teal-50 text-teal-700' : 'border-rose-200 bg-rose-50 text-rose-700'
            }`}
            role="status"
          >
            {message.text}
          </p>
        )}
      </div>

      <input ref={inputRef} type="file" accept="image/*" className="hidden" onChange={onPick} aria-label="Choose profile photo" />
    </div>
  );
}

/** Center-crops to a square and downscales in the browser, returns a JPEG data URL. */
async function resizeToSquareJpeg(file: File, size: number, quality: number): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('Could not read that image. Try another file.'));
      img.src = url;
    });
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Your browser does not support image processing.');
    const scale = Math.max(size / img.naturalWidth, size / img.naturalHeight);
    const w = img.naturalWidth * scale;
    const h = img.naturalHeight * scale;
    ctx.drawImage(img, (size - w) / 2, (size - h) / 2, w, h);
    return canvas.toDataURL('image/jpeg', quality);
  } finally {
    URL.revokeObjectURL(url);
  }
}
