import Link from "next/link";
import { db } from "@/lib/db";
import { ProCard } from "@/components/cards";
import { SectionTitle, EmptyState } from "@/components/ui";
import { formatMoney } from "@/lib/constants";

export const dynamic = "force-dynamic";
export const metadata = { title: "Professional Services" };

const METHOD_LABEL: Record<string, string> = {
  FIXED: "Fixed price", STARTING_FROM: "Starting from", HOURLY: "Hourly", PER_SQM: "Per m²", CUSTOM_QUOTATION: "Custom quotation",
};

export default async function ServicesPage({ searchParams }: { searchParams: Promise<{ group?: string; q?: string }> }) {
  const sp = await searchParams;
  const cats = await db.professionalCategory.findMany({ orderBy: { group: "asc" }, include: { _count: { select: { services: { where: { status: "PUBLISHED" } } } } } });
  const filteredCats = sp.group ? cats.filter((c) => c.group === sp.group) : cats;
  const catIds = filteredCats.map((c) => c.id);

  const services = await db.professionalService.findMany({
    where: { status: "PUBLISHED", categoryId: { in: catIds }, ...(sp.q ? { title: { contains: sp.q, mode: "insensitive" as const } } : {}) },
    include: { professionalProfile: true, category: true },
    orderBy: { createdAt: "desc" },
    take: 12,
  });
  const pros = await db.professionalProfile.findMany({
    where: { status: "APPROVED", ...(sp.q ? { displayName: { contains: sp.q, mode: "insensitive" as const } } : {}) },
    orderBy: [{ featured: "desc" }, { rating: "desc" }],
    take: 8,
  });

  const groups = [
    { id: "GLASS_AND_ALUMINIUM", label: "Glass & Aluminium" },
    { id: "CONSTRUCTION", label: "Construction" },
    { id: "GENERAL_SERVICES", label: "General Services" },
  ];

  return (
    <div className="container-il py-6">
      <div className="flex flex-wrap items-end justify-between gap-3 mb-4">
        <div>
          <h1 className="text-xl font-bold text-navy-900">Professional Services</h1>
          <p className="text-sm text-slate-500">Verified technicians, installers & contractors across Tanzania</p>
        </div>
        <Link href="/request-quote" className="btn-il btn-accent">Request multiple quotations</Link>
      </div>

      {/* category groups */}
      <div className="flex flex-wrap gap-2 mb-5">
        <Link href="/services" className={`chip-il border ${!sp.group ? "bg-navy-900 text-white border-navy-900" : "bg-white border-slate-300 text-slate-600"}`}>All</Link>
        {groups.map((g) => (
          <Link key={g.id} href={`/services?group=${g.id}`} className={`chip-il border ${sp.group === g.id ? "bg-navy-900 text-white border-navy-900" : "bg-white border-slate-300 text-slate-600"}`}>{g.label}</Link>
        ))}
      </div>

      {/* services */}
      <section>
        <SectionTitle title="Services" subtitle="Book directly or request a custom quotation" />
        {services.length === 0 ? (
          <EmptyState title="No services match" hint="Try another category or request a quotation instead." />
        ) : (
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-3">
            {services.map((s) => (
              <Link key={s.id} href={`/professionals/${s.professionalProfile.id}#services`} className="card-il p-4 hover:shadow-md">
                <div className="flex items-center justify-between">
                  <span className="chip-il bg-brand-50 text-brand-700">{s.category.name}</span>
                  <span className="text-xs text-slate-500">{METHOD_LABEL[s.pricingMethod] ?? s.pricingMethod}</span>
                </div>
                <div className="mt-2 font-bold text-navy-900">{s.title}</div>
                <p className="text-sm text-slate-500 line-clamp-2 mt-1">{s.description}</p>
                <div className="mt-2 flex items-center justify-between">
                  <span className="font-bold text-brand-600">
                    {s.pricingMethod === "CUSTOM_QUOTATION" ? "On request" : formatMoney(s.basePrice)}
                  </span>
                </div>
                <div className="mt-2 pt-2 border-t border-slate-100 text-xs text-slate-500 flex items-center justify-between">
                  <span>{s.professionalProfile.displayName} {s.professionalProfile.verified && "✓"}</span>
                  <span>{s.professionalProfile.region ?? ""}</span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* professionals */}
      <section className="mt-8">
        <SectionTitle title="Top professionals" subtitle="Verified profiles with completed jobs" />
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {pros.map((p) => <ProCard key={p.id} pro={{
            displayName: p.displayName,
            slug: p.slug,
            avatarUrl: p.avatarUrl,
            headline: p.headline,
            city: p.city,
            region: p.region,
            verified: p.verified,
            rating: p.rating,
            experienceYears: p.experienceYears,
            hourlyRateFrom: p.hourlyRateFrom,
          }} />)}
        </div>
      </section>

      {/* category chips */}
      <section className="mt-8">
        <SectionTitle title="All categories" />
        <div className="flex flex-wrap gap-2">
          {cats.map((c) => (
            <span key={c.id} className="chip-il bg-white border border-slate-300 text-slate-600">{c.name} · {c._count.services}</span>
          ))}
        </div>
      </section>
    </div>
  );
}
