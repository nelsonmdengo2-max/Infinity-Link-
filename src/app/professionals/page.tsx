import Link from 'next/link';
import { HardHat, SearchX } from 'lucide-react';
import { getT } from '@/lib/i18n';
import { db } from '@/lib/prisma';
import { ProCard } from '@/components/cards';
import { EmptyState } from '@/components/empty-state';
import { Field, Select } from '@/components/ui/form';
import { Button } from '@/components/ui/button';
import { PageSkeleton } from '@/components/page-skeleton';

export const metadata = { title: 'Professionals' };

function one(value: string | string[] | undefined): string {
  return Array.isArray(value) ? (value[0] ?? '') : (value ?? '');
}

export default async function ProfessionalsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [t, sp] = await Promise.all([getT(), searchParams]);
  const categorySlug = one(sp.category).trim();
  const city = one(sp.city).trim();

  const [categories, cities] = await Promise.all([
    db.professionalCategory.findMany({ orderBy: [{ group: 'asc' }, { name: 'asc' }] }),
    db.professionalProfile.findMany({
      where: { status: 'APPROVED', city: { not: null } },
      select: { city: true },
      distinct: ['city'],
      orderBy: { city: 'asc' },
    }),
  ]);

  const where: Record<string, unknown> = { status: 'APPROVED' };
  if (categorySlug) where.services = { some: { category: { slug: categorySlug } } };
  if (city) where.city = city;

  const pros = await db.professionalProfile.findMany({
    where,
    orderBy: [{ verified: 'desc' }, { featured: 'desc' }, { rating: 'desc' }],
    include: { services: { include: { category: true }, take: 3 } },
  });

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 lg:py-14">
      <header className="max-w-2xl">
        <h1 className="text-2xl font-bold text-navy sm:text-3xl">{t('pros.title')}</h1>
        <p className="mt-2 text-sm text-slate-500">{t('pros.subtitle')}</p>
      </header>

      <form className="mt-6 flex flex-wrap items-end gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm" role="search">
        <div className="w-full sm:w-64">
          <Field label="Service category" htmlFor="filter-category">
            <Select id="filter-category" name="category" defaultValue={categorySlug}>
              <option value="">All categories</option>
              {categories.map((c) => (
                <option key={c.id} value={c.slug}>
                  {c.name}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <div className="w-full sm:w-56">
          <Field label="City" htmlFor="filter-city">
            <Select id="filter-city" name="city" defaultValue={city}>
              <option value="">All cities</option>
              {cities.map((c) => (
                <option key={c.city} value={c.city ?? ''}>
                  {c.city}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <Button type="submit" variant="primary" className="mb-[22px]">
          Filter
        </Button>
        {(categorySlug || city) && (
          <Link href="/professionals" className="mb-[26px] text-sm font-semibold text-slate-500 hover:text-brand">
            Reset
          </Link>
        )}
      </form>

      {pros.length === 0 ? (
        <div className="mt-10">
          <EmptyState
            icon={city || categorySlug ? SearchX : HardHat}
            title={city || categorySlug ? 'No professionals match your filters' : t('common.empty')}
            description={
              city || categorySlug
                ? 'Try a different category or city.'
                : 'Approved professionals appear here automatically.'
            }
            action={
              <Link href="/request-quote" className="text-sm font-semibold text-brand hover:underline">
                Post a quotation request instead
              </Link>
            }
          />
        </div>
      ) : (
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {pros.map((pro) => (
            <div key={pro.id} className="flex flex-col">
              <ProCard
                pro={{
                  displayName: pro.displayName,
                  slug: pro.slug,
                  avatarUrl: pro.avatarUrl,
                  headline: pro.headline,
                  city: pro.city,
                  region: pro.region,
                  verified: pro.verified,
                  rating: pro.rating,
                  experienceYears: pro.experienceYears,
                  hourlyRateFrom: pro.hourlyRateFrom,
                }}
              />
              {pro.services.length > 0 && (
                <p className="mt-2 px-1 text-xs text-slate-500">
                  {pro.services.map((s) => s.category.name).filter((v, i, a) => a.indexOf(v) === i).join(' - ')}
                </p>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function Loading() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-10">
      <PageSkeleton />
    </div>
  );
}
