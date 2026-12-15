import { Suspense } from 'react';
import Link from 'next/link';
import { Store, HardHat, ShoppingBag, CheckCircle2 } from 'lucide-react';
import { db } from '@/lib/prisma';
import { cn } from '@/lib/utils';
import { PageSkeleton } from '@/components/page-skeleton';
import { RegisterForm, type RegisterRole } from './register-form';

export const metadata = { title: 'Create Account' };

const ROLE_CARDS: Array<{ role: RegisterRole; icon: typeof Store; title: string; desc: string; perks: string[] }> = [
  {
    role: 'customer',
    icon: ShoppingBag,
    title: 'Shop as a Customer',
    desc: 'Buy materials and hire professionals.',
    perks: ['Free account', 'Order tracking', 'Wishlist and reviews'],
  },
  {
    role: 'vendor',
    icon: Store,
    title: 'Sell as a Vendor',
    desc: 'Open your own online shop on the marketplace.',
    perks: ['Free registration, no subscription', 'Only 10% commission per sale', 'Dashboard for products and orders'],
  },
  {
    role: 'professional',
    icon: HardHat,
    title: 'Work as a Professional',
    desc: 'Offer installation and construction services.',
    perks: ['Free registration, no subscription', 'Keep 85% of every job', 'Receive bookings and quote requests'],
  },
];

function one(value: string | string[] | undefined): string {
  return Array.isArray(value) ? (value[0] ?? '') : (value ?? '');
}

export default function RegisterPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return (
    <div className="mx-auto max-w-6xl px-4 py-12 lg:py-16">
      <div className="mx-auto max-w-2xl text-center">
        <h1 className="text-2xl font-bold text-navy sm:text-3xl">Create your INFINITY LINK account</h1>
        <p className="mt-2 text-sm text-slate-500 sm:text-base">
          Registration is free for everyone. The platform earns only a commission on completed sales and jobs.
        </p>
      </div>

      <div className="mt-10 grid gap-4 md:grid-cols-3">
        {ROLE_CARDS.map((card) => (
          <RoleCard key={card.role} card={card} />
        ))}
      </div>

      <div className="mx-auto mt-10 max-w-xl">
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          <Suspense fallback={<PageSkeleton />}>
            <RegisterNextAware sp={searchParams} />
          </Suspense>
        </div>
      </div>
    </div>
  );
}

function RoleCard({ card }: { card: (typeof ROLE_CARDS)[number] }) {
  const Icon = card.icon;
  return (
    <Link
      href={`/register?role=${card.role}`}
      className="group block rounded-xl border border-slate-200 bg-white p-6 shadow-sm transition-shadow hover:shadow-md"
    >
      <span className="flex h-11 w-11 items-center justify-center rounded-lg bg-accent/10">
        <Icon className="h-5 w-5 text-accent" aria-hidden="true" />
      </span>
      <h2 className="mt-4 text-base font-bold text-navy group-hover:text-brand">{card.title}</h2>
      <p className="mt-1 text-sm text-slate-500">{card.desc}</p>
      <ul className="mt-4 space-y-1.5">
        {card.perks.map((perk) => (
          <li key={perk} className="flex items-start gap-2 text-xs text-slate-600">
            <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent" aria-hidden="true" />
            {perk}
          </li>
        ))}
      </ul>
    </Link>
  );
}

async function RegisterNextAware({ sp }: { sp: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await sp;
  const roleParam = one(params.role);
  const role: RegisterRole = roleParam === 'vendor' || roleParam === 'professional' ? roleParam : 'customer';

  const categories = await db.professionalCategory.findMany({ orderBy: [{ group: 'asc' }, { name: 'asc' } ] });
  const serviceCategories = categories.map((c) => ({ id: c.id, name: c.name, group: c.group }));

  return <RegisterForm role={role} serviceCategories={serviceCategories} />;
}
