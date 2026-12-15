import Link from 'next/link';
import { ShieldAlert } from 'lucide-react';
import { getSession } from '@/lib/auth';

export const metadata = { title: 'Access Denied' };

export default async function AccessDeniedPage() {
  const session = await getSession();
  return (
    <div className="mx-auto flex max-w-xl flex-col items-center px-4 py-24 text-center">
      <span className="flex h-14 w-14 items-center justify-center rounded-full bg-rose-50">
        <ShieldAlert className="h-7 w-7 text-rose-600" aria-hidden="true" />
      </span>
      <h1 className="mt-4 text-2xl font-bold text-navy">Access denied</h1>
      <p className="mt-3 text-sm text-slate-600">
        {session
          ? 'Your account does not have permission to view this area. If you believe this is a mistake, contact support.'
          : 'Please log in with an account that has permission to view this area.'}
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <Link href="/" className="rounded-lg bg-brand px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-dark">
          Back to Home
        </Link>
        {!session && (
          <Link href="/login" className="rounded-lg border border-slate-300 px-5 py-2.5 text-sm font-semibold text-slate-700 hover:border-brand hover:text-brand">
            Go to Login
          </Link>
        )}
      </div>
    </div>
  );
}
