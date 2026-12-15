import { Suspense } from 'react';
import { Logo } from '@/components/logo';
import { LoginForm } from './login-form';
import { PageSkeleton } from '@/components/page-skeleton';

export const metadata = { title: 'Log In' };

export default function LoginPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return (
    <div className="mx-auto max-w-6xl px-4 py-12 lg:py-20">
      <div className="mx-auto w-full max-w-md">
        <div className="mb-8 text-center">
          <div className="mb-4 flex justify-center">
            <Logo height={52} />
          </div>
          <h1 className="text-2xl font-bold text-navy">Welcome back</h1>
          <p className="mt-1 text-sm text-slate-500">Log in to manage orders, bookings and your store.</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <Suspense fallback={<PageSkeleton />}>
            <LoginNextAware sp={searchParams} />
          </Suspense>
        </div>
      </div>


    </div>
  );
}

async function LoginNextAware({ sp }: { sp: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await sp;
  const rawNext = Array.isArray(params.next) ? params.next[0] : params.next;
  const next = rawNext && rawNext.startsWith('/') ? rawNext : '';
  return <LoginForm next={next} />;
}
