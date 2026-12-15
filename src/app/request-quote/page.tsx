import { FileText } from 'lucide-react';
import { getT } from '@/lib/i18n';
import { db } from '@/lib/prisma';
import { PageSkeleton } from '@/components/page-skeleton';
import { QuoteRequestForm } from './quote-forms';

export const metadata = { title: 'Request a Quotation' };

export default async function RequestQuotePage() {
  const t = await getT();
  const categories = await db.professionalCategory.findMany({ orderBy: [{ group: 'asc' }, { name: 'asc' }] });

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 lg:py-14">
      <header className="mx-auto max-w-2xl text-center">
        <h1 className="text-2xl font-bold text-navy sm:text-3xl">{t('quote.title')}</h1>
        <p className="mt-2 text-sm text-slate-500">{t('quote.subtitle')}</p>
      </header>

      <div className="mt-10 grid gap-8 lg:grid-cols-[1fr_360px]">
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          <QuoteRequestForm
            categories={categories.map((c) => ({ id: c.id, name: c.name, group: c.group }))}
          />
        </div>
        <aside className="space-y-4">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-6">
            <h2 className="flex items-center gap-2 text-sm font-bold text-navy">
              <FileText className="h-4 w-4 text-accent" aria-hidden="true" /> What happens next
            </h2>
            <ol className="mt-3 space-y-2 text-xs leading-5 text-slate-600">
              <li>1. Approved professionals whose services match your category are notified immediately.</li>
              <li>2. They send quotations with an amount, timeline and message.</li>
              <li>3. You compare offers in your dashboard and accept the one you like.</li>
              <li>4. A booking is created automatically and you pay securely online (15% platform commission on services).</li>
            </ol>
          </div>
          <div className="rounded-xl bg-navy p-6 text-white">
            <p className="text-sm font-bold">Tip</p>
            <p className="mt-1.5 text-xs leading-5 text-slate-300">
              Include measurements, preferred materials and photos of the site in your description. Detailed requests
              receive faster, more accurate quotations.
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}

export function Loading() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-10">
      <PageSkeleton />
    </div>
  );
}
