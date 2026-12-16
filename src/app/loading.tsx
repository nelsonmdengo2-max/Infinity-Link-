import { Loader2 } from 'lucide-react';
import { PageSkeleton } from '@/components/page-skeleton';

/**
 * Root loading boundary: any route without its own loading.tsx shows this
 * instantly while the server renders, so taps never feel dead on mobile.
 */
export default function RootLoading() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-10" role="status" aria-live="polite">
      <p className="mb-4 inline-flex items-center gap-2 text-sm font-medium text-slate-400">
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
        Loading...
      </p>
      <PageSkeleton />
    </div>
  );
}
