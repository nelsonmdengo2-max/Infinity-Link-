import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { OnboardingForm } from "./onboarding-form";

export const dynamic = "force-dynamic";

export default async function OnboardingPage({ searchParams }: { searchParams: Promise<{ type?: string }> }) {
  const user = await getSession();
  if (!user) redirect("/login?next=/onboarding");
  const { type } = await searchParams;

  const vendor = await db.vendorProfile.findUnique({ where: { userId: user.user.id } });
  const pro = await db.professionalProfile.findUnique({ where: { userId: user.user.id } });
  const productCats = await db.productCategory.findMany({ orderBy: { name: "asc" } });
  const proCats = await db.professionalCategory.findMany({ orderBy: { group: "asc" } });
  const regions = await db.region.findMany({ include: { country: true }, orderBy: { name: "asc" } });

  return (
    <div className="container-il py-8 max-w-2xl">
      <h1 className="text-xl font-bold text-navy-900">
        {type === "vendor" ? "Vendor application" : type === "professional" ? "Professional application" : "Join as partner"}
      </h1>
      <p className="text-sm text-slate-500 mt-1 mb-6">
        Registration is <strong>free</strong>. Applications are reviewed by the Infinity Link team before your shop or profile goes live.
      </p>
      {(vendor || pro) && (
        <div className="card-il p-4 mb-6 bg-teal-50 border-teal-100">
          <div className="font-semibold text-navy-900">You already have {vendor ? "a vendor shop" : "a professional profile"}.</div>
          <div className="text-sm text-slate-600">Status: {vendor?.status ?? pro?.status}. Go to {vendor ? "/vendor" : "/pro"} dashboard.</div>
        </div>
      )}
      <OnboardingForm
        type={type === "professional" ? "professional" : "vendor"}
        productCats={productCats.map((c) => ({ id: c.id, name: c.name }))}
        proCats={proCats.map((c) => ({ id: c.id, name: `${c.name} (${c.group.replaceAll("_", " ").toLowerCase()})` }))}
        regions={regions.map((r) => ({ id: r.id, name: `${r.name} — ${r.country.name}` }))}
      />
    </div>
  );
}
