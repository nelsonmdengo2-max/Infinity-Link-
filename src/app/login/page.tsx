import { Suspense } from 'react';
import { Logo } from '@/components/logo';
import { LoginForm } from './login-form';
import { PageSkeleton } from '@/components/page-skeleton';

export const metadata = { title: 'Log In' };

const DEMO_ACCOUNTS = [
  { role: 'Admin', email: 'admin@infinitylink.co.tz', password: 'Admin@2026' },
  { role: 'Vendor', email: 'vendor1@infinitylink.co.tz', password: 'Vendor@2026' },
  { role: 'Professional', email: 'pro1@infinitylink.co.tz', password: 'Pro@2026' },
  { role: 'Customer', email: 'customer@infinitylink.co.tz', password: 'Customer@2026' },
];

export default function LoginPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return (
    <div className="mx-auto grid max-w-6xl gap-10 px-4 py-12 lg:grid-cols-2 lg:py-20">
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

      <aside className="mx-auto w-full max-w-md lg:mt-[104px]">
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-6">
          <h2 className="text-sm font-bold uppercase tracking-wide text-slate-500">Demo accounts</h2>
          <p className="mt-1 text-xs text-slate-500">
            Use these seeded accounts to explore each area of the platform.
          </p>
          <ul className="mt-4 space-y-3">
            {DEMO_ACCOUNTS.map((account) => (
              <li key={account.email} className="rounded-lg border border-slate-200 bg-white px-3 py-2.5">
                <p className="text-xs font-bold uppercase tracking-wide text-accent-dark">{account.role}</p>
                <p className="mt-0.5 font-mono text-sm text-slate-800">{account.email}</p>
                <p className="font-mono text-sm text-slate-500">{account.password}</p>
              </li>
            ))}
          </ul>
        </div>
      </aside>
    </div>
  );
}

async function LoginNextAware({ sp }: { sp: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await sp;
  const rawNext = Array.isArray(params.next) ? params.next[0] : params.next;
  const next = rawNext && rawNext.startsWith('/') ? rawNext : '';
  return <LoginForm next={next} />;
}
