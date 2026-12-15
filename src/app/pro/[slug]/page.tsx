import { notFound } from 'next/navigation';
import { BadgeCheck, CalendarDays, GraduationCap, MapPin, Wrench } from 'lucide-react';
import { getT } from '@/lib/i18n';
import { db } from '@/lib/prisma';
import { formatTZS, moneyNum } from '@/lib/money';
import { StarRating } from '@/components/star-rating';
import { EmptyState } from '@/components/empty-state';
import { ReviewForm } from '@/components/review-form';
import { Badge } from '@/components/ui/form';
import { LinkButton } from '@/components/ui/button';
import { getSession } from '@/lib/auth';
import { formatDate } from '@/lib/utils';
import { avatarDataUri } from '@/lib/svg';
import { PageSkeleton } from '@/components/page-skeleton';

function pricingLabel(method: string): string {
  switch (method) {
    case 'FIXED':
      return 'Fixed price';
    case 'STARTING_FROM':
      return 'Starting from';
    case 'HOURLY':
      return 'Per hour';
    case 'PER_SQM':
      return 'Per square metre';
    case 'CUSTOM_QUOTATION':
      return 'Custom quotation';
    default:
      return method;
  }
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const pro = await db.professionalProfile.findUnique({ where: { slug }, select: { displayName: true } });
  return { title: pro?.displayName ?? 'Professional' };
}

export default async function ProProfilePage({ params }: { params: Promise<{ slug: string }> }) {
  const [{ slug }, t, session] = await Promise.all([params, getT(), getSession()]);

  const pro = await db.professionalProfile.findUnique({
    where: { slug },
    include: { services: { include: { category: true }, orderBy: { createdAt: 'asc' } }, portfolios: true },
  });
  if (!pro || pro.status !== 'APPROVED') notFound();

  const [reviews, reviewAgg] = await Promise.all([
    db.review.findMany({
      where: { targetType: 'PROFESSIONAL', targetId: pro.id },
      include: { author: true },
      orderBy: { createdAt: 'desc' },
      take: 20,
    }),
    db.review.aggregate({ _avg: { rating: true }, _count: true, where: { targetType: 'PROFESSIONAL', targetId: pro.id } }),
  ]);

  const rating = reviewAgg._avg.rating ?? moneyNum(pro.rating);
  const avatar = pro.avatarUrl ?? avatarDataUri(pro.displayName);
  const back = `/pro/${pro.slug}`;

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 lg:py-14">
      {/* Profile header */}
      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
          <span className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-full border border-slate-200 bg-slate-100">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={avatar} alt={pro.displayName} className="h-full w-full object-cover" />
          </span>
          <div className="min-w-0 flex-1">
            <h1 className="flex flex-wrap items-center gap-2 text-xl font-bold text-navy sm:text-2xl">
              {pro.displayName}
              {pro.verified && (
                <span className="inline-flex items-center gap-1 text-sm font-semibold text-teal-600">
                  <BadgeCheck className="h-5 w-5" aria-hidden="true" /> {t('pro.verified')}
                </span>
              )}
            </h1>
            {pro.headline && <p className="mt-1 text-sm text-slate-600">{pro.headline}</p>}
            <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-slate-500">
              <span className="flex items-center gap-1.5">
                <StarRating value={rating} />
                {rating.toFixed(1)} ({reviewAgg._count} reviews)
              </span>
              <span className="flex items-center gap-1">
                <GraduationCap className="h-3.5 w-3.5" aria-hidden="true" /> {pro.experienceYears} {t('pro.experience')}
              </span>
              <span className="flex items-center gap-1">
                <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                {pro.city ?? pro.region ?? 'Tanzania'}
              </span>
            </div>
          </div>
          {pro.hourlyRateFrom && (
            <div className="text-right">
              <p className="text-xs text-slate-500">Rates from</p>
              <p className="text-lg font-bold text-navy">{formatTZS(pro.hourlyRateFrom)}</p>
            </div>
          )}
        </div>
        {pro.bio && <p className="mt-5 max-w-3xl whitespace-pre-line text-sm leading-6 text-slate-600">{pro.bio}</p>}
      </div>

      <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_320px]">
        <div className="space-y-10">
          {/* Services */}
          <section>
            <h2 className="flex items-center gap-2 text-lg font-bold text-navy">
              <Wrench className="h-5 w-5 text-accent" aria-hidden="true" /> {t('pro.services')}
            </h2>
            {pro.services.filter((s) => s.status === 'PUBLISHED').length === 0 ? (
              <div className="mt-4">
                <EmptyState title="No published services" description="This professional has not listed services yet. Send a quotation request instead." />
              </div>
            ) : (
              <ul className="mt-4 space-y-4">
                {pro.services
                  .filter((s) => s.status === 'PUBLISHED')
                  .map((service) => (
                    <li key={service.id} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <p className="text-xs font-semibold uppercase tracking-wide text-accent-dark">{service.category.name}</p>
                          <h3 className="mt-1 text-base font-bold text-slate-900">{service.title}</h3>
                          {service.description && <p className="mt-1.5 text-sm leading-6 text-slate-600">{service.description}</p>}
                          <div className="mt-2 flex flex-wrap gap-2 text-xs text-slate-500">
                            {service.estimatedDuration && (
                              <span className="inline-flex items-center gap-1">
                                <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" /> {service.estimatedDuration}
                              </span>
                            )}
                            <Badge tone="slate">
                              {service.locationType === 'ONSITE' ? 'On site' : service.locationType === 'REMOTE' ? 'Remote' : 'On site or remote'}
                            </Badge>
                          </div>
                        </div>
                        <div className="text-right">
                          {service.pricingMethod === 'CUSTOM_QUOTATION' || !service.basePrice ? (
                            <p className="text-sm font-semibold text-slate-700">{pricingLabel(service.pricingMethod)}</p>
                          ) : (
                            <>
                              <p className="text-xs text-slate-500">{pricingLabel(service.pricingMethod)}</p>
                              <p className="text-lg font-bold text-navy">{formatTZS(service.basePrice)}</p>
                            </>
                          )}
                          {service.pricingMethod !== 'CUSTOM_QUOTATION' ? (
                            <LinkButton href={`/book/${service.id}`} variant="accent" size="sm" className="mt-3">
                              {t('common.bookNow')}
                            </LinkButton>
                          ) : (
                            <LinkButton href="/request-quote" variant="outline" size="sm" className="mt-3">
                              Request quote
                            </LinkButton>
                          )}
                        </div>
                      </div>
                    </li>
                  ))}
              </ul>
            )}
          </section>

          {/* Portfolio */}
          {pro.portfolios.length > 0 && (
            <section>
              <h2 className="text-lg font-bold text-navy">{t('pro.portfolio')}</h2>
              <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3">
                {pro.portfolios.map((item) => (
                  <figure key={item.id} className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={item.url} alt={item.caption ?? 'Portfolio work'} className="aspect-[4/3] w-full object-cover" />
                    {item.caption && <figcaption className="p-3 text-xs text-slate-600">{item.caption}</figcaption>}
                  </figure>
                ))}
              </div>
            </section>
          )}

          {/* Reviews */}
          <section id="reviews">
            <h2 className="text-lg font-bold text-navy">Reviews</h2>
            <div className="mt-4 grid gap-6 lg:grid-cols-[1fr_360px]">
              <div className="space-y-4">
                {reviews.length === 0 ? (
                  <EmptyState title="No reviews yet" description="Customers can review this professional after a completed job." />
                ) : (
                  reviews.map((review) => (
                    <article key={review.id} className="rounded-xl border border-slate-200 bg-white p-4">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-navy text-xs font-bold text-white">
                            {review.author.name.charAt(0).toUpperCase()}
                          </span>
                          <div>
                            <p className="text-sm font-semibold text-slate-900">{review.author.name}</p>
                            <p className="text-xs text-slate-500">{formatDate(review.createdAt)}</p>
                          </div>
                        </div>
                        <StarRating value={review.rating} />
                      </div>
                      <p className="mt-3 text-sm leading-6 text-slate-700">{review.comment}</p>
                    </article>
                  ))
                )}
              </div>
              <div>
                {session ? (
                  <ReviewForm targetType="PROFESSIONAL" targetId={pro.id} back={back} />
                ) : (
                  <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center">
                    <p className="text-sm text-slate-600">Log in to review this professional.</p>
                    <LinkButton href={`/login?next=${encodeURIComponent(back)}`} variant="outline" size="sm" className="mt-3">
                      {t('nav.login')}
                    </LinkButton>
                  </div>
                )}
              </div>
            </div>
          </section>
        </div>

        {/* Sidebar */}
        <aside className="space-y-4">
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <h2 className="text-sm font-bold text-navy">{t('pro.serviceAreas')}</h2>
            <div className="mt-3 flex flex-wrap gap-2">
              {(pro.serviceAreas.length > 0 ? pro.serviceAreas : [pro.city ?? pro.region ?? 'Tanzania']).map((area) => (
                <Badge key={area} tone="teal">
                  {area}
                </Badge>
              ))}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <h2 className="text-sm font-bold text-navy">Work preference</h2>
            <p className="mt-2 text-sm text-slate-600">
              {pro.services.some((s) => s.locationType === 'REMOTE' || s.locationType === 'BOTH')
                ? 'Available on site and for remote consultations.'
                : 'Works on site.'}
            </p>
            <p className="mt-2 text-xs text-slate-500">Platform commission: 15% per completed job. Booking is free.</p>
          </div>
          <div className="rounded-xl bg-navy p-5 text-white">
            <p className="text-sm font-bold">Need something custom?</p>
            <p className="mt-1 text-xs text-slate-300">Describe your project and receive quotations from matching professionals.</p>
            <LinkButton href="/request-quote" variant="accent" size="sm" className="mt-4">
              {t('common.requestQuote')}
            </LinkButton>
          </div>
        </aside>
      </div>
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
