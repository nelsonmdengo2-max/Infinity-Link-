import { notFound, redirect } from 'next/navigation';
import Link from 'next/link';
import { CalendarDays, Clock, MapPin, ShieldCheck, Wrench } from 'lucide-react';
import { getT } from '@/lib/i18n';
import { db } from '@/lib/prisma';
import { getSession } from '@/lib/auth';
import { formatTZS } from '@/lib/money';
import { BadgeCheck, MessageSquareWarning } from 'lucide-react';
import { StarRating } from '@/components/star-rating';
import { Badge } from '@/components/ui/form';
import { LinkButton } from '@/components/ui/button';
import { avatarDataUri } from '@/lib/svg';
import { BookingForm } from '@/app/request-quote/quote-forms';

export async function generateMetadata({ params }: { params: Promise<{ serviceId: string }> }) {
  const { serviceId } = await params;
  const service = await db.professionalService.findUnique({ where: { id: serviceId }, select: { title: true } });
  return { title: service?.title ?? 'Book a Service' };
}

export default async function BookServicePage({ params }: { params: Promise<{ serviceId: string }> }) {
  const [{ serviceId }, t, session] = await Promise.all([params, getT(), getSession()]);

  const service = await db.professionalService.findUnique({
    where: { id: serviceId },
    include: { professionalProfile: true, category: true },
  });
  if (!service || service.status !== 'PUBLISHED' || service.professionalProfile.status !== 'APPROVED') notFound();

  const pro = service.professionalProfile;
  const back = `/book/${service.id}`;
  if (!session) redirect(`/login?next=${encodeURIComponent(back)}`);

  const pricingLabels: Record<string, string> = {
    FIXED: 'Fixed price',
    STARTING_FROM: 'Starting from',
    HOURLY: 'Per hour',
    PER_SQM: 'Per square metre',
    CUSTOM_QUOTATION: 'Custom quotation',
  };

  const avatar = pro.avatarUrl ?? avatarDataUri(pro.displayName);
  // eslint-disable-next-line react-hooks/purity -- Server-rendered booking date boundary.
  const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 lg:py-14">
      <nav className="text-xs text-slate-500" aria-label="Breadcrumb">
        <Link href="/professionals" className="hover:text-brand">
          {t('pros.title')}
        </Link>
        <span className="mx-2">/</span>
        <Link href={`/pro/${pro.slug}`} className="hover:text-brand">
          {pro.displayName}
        </Link>
        <span className="mx-2">/</span>
        <span className="text-slate-700">{t('book.title')}</span>
      </nav>

      <h1 className="mt-3 text-2xl font-bold text-navy sm:text-3xl">{t('book.title')}</h1>

      <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_400px]">
        {/* Service summary */}
        <div className="space-y-6">
          <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
            <p className="text-xs font-semibold uppercase tracking-wide text-accent-dark">{service.category.name}</p>
            <h2 className="mt-1 text-lg font-bold text-slate-900">{service.title}</h2>
            {service.description && <p className="mt-2 text-sm leading-6 text-slate-600">{service.description}</p>}
            <div className="mt-4 flex flex-wrap gap-2">
              <Badge tone="teal">{pricingLabels[service.pricingMethod] ?? service.pricingMethod}</Badge>
              {service.basePrice && <Badge tone="navy">{formatTZS(service.basePrice)}</Badge>}
              {service.estimatedDuration && (
                <Badge tone="slate">
                  <Clock className="mr-1 h-3 w-3" aria-hidden="true" /> {service.estimatedDuration}
                </Badge>
              )}
              <Badge tone="slate">
                {service.locationType === 'ONSITE' ? 'On site' : service.locationType === 'REMOTE' ? 'Remote' : 'On site or remote'}
              </Badge>
            </div>
          </div>

          {/* Professional card */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center gap-4">
              <span className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-full border border-slate-200 bg-slate-100">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={avatar} alt={pro.displayName} className="h-full w-full object-cover" />
              </span>
              <div className="min-w-0">
                <p className="flex items-center gap-2 text-sm font-bold text-navy">
                  {pro.displayName}
                  {pro.verified && <BadgeCheck className="h-4 w-4 text-teal-600" aria-hidden="true" />}
                </p>
                <p className="mt-0.5 text-xs text-slate-500">{pro.headline}</p>
                <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                  <StarRating value={Number(pro.rating)} />
                  <span>{pro.experienceYears} {t('pro.experience')}</span>
                  <span className="flex items-center gap-1">
                    <MapPin className="h-3 w-3" aria-hidden="true" />
                    {pro.city ?? pro.region ?? 'Tanzania'}
                  </span>
                </div>
              </div>
              <LinkButton href={`/pro/${pro.slug}`} variant="outline" size="sm" className="ml-auto shrink-0">
                View profile
              </LinkButton>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-5 text-sm text-slate-600">
            <h3 className="flex items-center gap-2 text-sm font-bold text-navy">
              <ShieldCheck className="h-4 w-4 text-accent" aria-hidden="true" /> How booking payments work
            </h3>
            <ol className="mt-3 space-y-1.5 text-xs leading-5">
              <li>1. You send the request with your preferred date.</li>
              <li>2. The professional accepts it (or proposes changes).</li>
              <li>3. You pay securely on INFINITY LINK; the platform holds the funds.</li>
              <li>4. After the job is completed you confirm, and the professional is paid out (platform commission: 15%).</li>
            </ol>
          </div>
        </div>

        {/* Booking form */}
        <aside>
          {service.pricingMethod === 'CUSTOM_QUOTATION' || !service.basePrice ? (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-6">
              <h2 className="flex items-center gap-2 text-base font-bold text-amber-900">
                <MessageSquareWarning className="h-5 w-5" aria-hidden="true" /> Priced by custom quotation
              </h2>
              <p className="mt-2 text-sm leading-6 text-amber-800">
                {t('book.customQuotation')} Describe your project once and receive quotes from this professional and
                other matching experts.
              </p>
              <LinkButton href="/request-quote" variant="primary" className="mt-4 w-full">
                Request a quotation
              </LinkButton>
              <LinkButton href={`/pro/${pro.slug}`} variant="outline" className="mt-2 w-full">
                Back to profile
              </LinkButton>
            </div>
          ) : (
            <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
              <h2 className="flex items-center gap-2 text-base font-bold text-navy">
                <Wrench className="h-5 w-5 text-accent" aria-hidden="true" /> Booking details
              </h2>
              <p className="mb-4 mt-1 text-sm text-slate-500">
                Service price: <span className="font-bold text-navy">{formatTZS(service.basePrice)}</span>
              </p>
              <BookingForm serviceId={service.id} minDate={tomorrow} />
            </div>
          )}
          <p className="mt-4 flex items-center justify-center gap-1.5 text-xs text-slate-400">
            <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
            Bookings are date preferences — the professional confirms the final schedule.
          </p>
        </aside>
      </div>
    </div>
  );
}

export function Loading() {
  return <div className="mx-auto max-w-5xl px-4 py-10" />;
}
