'use client';

import { useState } from 'react';
import { cn } from '@/lib/utils';

export function ProductGallery({ images, alt }: { images: string[]; alt: string }) {
  const [active, setActive] = useState(0);
  const safe = images.length > 0 ? images : [''];
  return (
    <div>
      <div className="aspect-[4/3] overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
        {safe[active] ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={safe[active]} alt={alt} className="h-full w-full object-cover" />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-5xl font-bold text-slate-300">IL</div>
        )}
      </div>
      {safe.length > 1 && (
        <div className="mt-3 flex gap-2 overflow-x-auto scrollbar-thin">
          {safe.map((src, i) => (
            <button
              key={i}
              type="button"
              onClick={() => setActive(i)}
              aria-label={`Show image ${i + 1}`}
              className={cn(
                'h-16 w-16 shrink-0 overflow-hidden rounded-lg border-2',
                i === active ? 'border-accent' : 'border-slate-200 hover:border-slate-300',
              )}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={src} alt="" className="h-full w-full object-cover" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
