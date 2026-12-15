import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { formatMoney } from "@/lib/constants";
import { Stars } from "@/components/ui";
import { BadgeCheck, MapPin } from "lucide-react";
import { getSession } from "@/lib/auth";
import { BookingButtons, ContactProButton } from "./actions";

export const dynamic = "force-dynamic";

export default async function ProfessionalPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const pro = await db.professionalProfile.findFirst({
    where: { slug },
    include: {
      services: { where: { status: "PUBLISHED" }, include: { category: true } },
      portfolios: true,
    },
  });
  if (!pro || pro.status !== "APPROVED") notFound();
  const user = await getSession();

  const [reviews, reviewAgg, completedJobs] = await Promise.all([
    db.review.findMany({
      where: { targetType: "PROFESSIONAL", targetId: pro.id },
      include: { author: { select: { name: true } } },
      orderBy: { createdAt: "desc" },
      take: 6,
    }),
    db.review.aggregate({ _count: true, where: { targetType: "PROFESSIONAL", targetId: pro.id } }),
    db.booking.count({ where: { professionalProfileId: pro.id, status: { in: ["COMPLETED", "CUSTOMER_CONFIRMED"] } } }),
  ]);

  const reviewCount = reviewAgg._count;
  const categories = [...new Map(pro.services.map((s) => [s.category.id, s.category])).values()];

  const METHOD_LABEL: Record<string, string> = {
    FIXED: "Fixed", STARTING_FROM: "From", HOURLY: "Hourly", PER_SQM: "Per m²", CUSTOM_QUOTATION: "On request",
  };

  return (
    <div className="container-il py-6 max-w-5xl">
      <div className="card-il p-5">
        <div className="flex flex-wrap items-start gap-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={pro.avatarUrl ?? "/img/avatar-placeholder.svg"} alt={pro.displayName} className="w-24 h-24 rounded-2xl object-cover border-2 border-teal-100" />
          <div className="flex-1 min-w-[220px]">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-2xl font-bold text-navy-900">{pro.displayName}</h1>
              {pro.verified && <span className="chip-il bg-teal-100 text-teal-600"><BadgeCheck size={12} /> Verified</span>}
              {pro.featured && <span className="chip-il bg-brand-100 text-brand-700">Featured</span>}
            </div>
            {pro.headline && <p className="text-slate-600 mt-1">{pro.headline}</p>}
            <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-slate-500">
              {reviewCount > 0 && <span className="inline-flex items-center gap-1"><Stars value={Number(pro.rating)} /> {reviewCount} reviews</span>}
              <span>{completedJobs} completed jobs</span>
              <span>{pro.experienceYears} yrs experience</span>
              <span className="inline-flex items-center gap-1"><MapPin size={14} /> {pro.region ?? "Tanzania"}</span>
            </div>
            {pro.bio && <p className="text-sm text-slate-600 mt-3 whitespace-pre-line">{pro.bio}</p>}
            <div className="mt-3 flex flex-wrap gap-1.5">
              {categories.map((c) => <span key={c.id} className="chip-il bg-brand-50 text-brand-700">{c.name}</span>)}
            </div>
          </div>
          <div className="flex flex-col gap-2">
            {pro.hourlyRateFrom && <div className="text-lg font-bold text-brand-600">{formatMoney(pro.hourlyRateFrom)}<span className="text-xs font-normal text-slate-500">/hr</span></div>}
            <ContactProButton proUserId={pro.userId} proName={pro.displayName} loggedIn={!!user} />
            <a href="#services" className="btn-il btn-primary">Book a service</a>
          </div>
        </div>
      </div>

      {/* services */}
      <section id="services" className="mt-6">
        <h2 className="text-lg font-bold text-navy-900 mb-3">Services & booking</h2>
        {pro.services.length === 0 ? (
          <div className="card-il p-6 text-center text-slate-500 text-sm">No published services yet — use the quotation request to invite this professional.</div>
        ) : (
          <div className="grid md:grid-cols-2 gap-3">
            {pro.services.map((s) => (
              <div key={s.id} className="card-il p-4">
                <div className="flex items-center justify-between">
                  <span className="chip-il bg-brand-50 text-brand-700">{s.category.name}</span>
                  <span className="text-xs text-slate-500">{s.estimatedDuration ?? ""}</span>
                </div>
                <div className="mt-2 font-bold text-navy-900">{s.title}</div>
                <p className="text-sm text-slate-500 mt-1 line-clamp-2">{s.description}</p>
                <div className="mt-3 flex items-center justify-between">
                  <div>
                    <span className="text-lg font-bold text-brand-600">
                      {s.pricingMethod === "CUSTOM_QUOTATION" ? "On request" : `${METHOD_LABEL[s.pricingMethod] ?? ""} ${formatMoney(s.basePrice)}`}
                    </span>
                    <span className="text-xs text-slate-500"> {s.pricingMethod === "HOURLY" ? "/hr" : s.pricingMethod === "PER_SQM" ? "/m²" : ""}</span>
                  </div>
                  <BookingButtons
                    serviceId={s.id}
                    title={s.title}
                    isCustom={s.pricingMethod === "CUSTOM_QUOTATION"}
                    loggedIn={!!user}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* portfolio */}
      {pro.portfolios.length > 0 && (
        <section className="mt-6">
          <h2 className="text-lg font-bold text-navy-900 mb-3">Portfolio</h2>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {pro.portfolios.map((w) => (
              <div key={w.id} className="card-il overflow-hidden">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={w.url} alt={w.caption ?? pro.displayName} className="aspect-square object-cover w-full" />
                <div className="p-2 text-sm font-medium text-navy-900">{w.caption}</div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* service areas */}
      {pro.serviceAreas.length > 0 && (
        <section className="mt-6">
          <h2 className="text-lg font-bold text-navy-900 mb-2">Service areas</h2>
          <div className="flex flex-wrap gap-2">
            {pro.serviceAreas.map((a) => <span key={a} className="chip-il bg-white border border-slate-300 text-slate-600"><MapPin size={11} /> {a}</span>)}
          </div>
        </section>
      )}

      {/* reviews */}
      <section className="mt-6 pb-8">
        <h2 className="text-lg font-bold text-navy-900 mb-3">Reviews</h2>
        {reviews.length === 0 ? (
          <div className="card-il p-6 text-center text-slate-500 text-sm">No reviews yet.</div>
        ) : (
          <div className="grid md:grid-cols-2 gap-3">
            {reviews.map((r) => (
              <div key={r.id} className="card-il p-4">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-sm text-navy-900">{r.author.name}</span>
                  <Stars value={r.rating} />
                </div>
                {r.comment && <p className="text-sm text-slate-600 mt-1.5">{r.comment}</p>}
                {r.verifiedPurchase && <span className="chip-il bg-teal-100 text-teal-600 mt-2">Verified job</span>}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
