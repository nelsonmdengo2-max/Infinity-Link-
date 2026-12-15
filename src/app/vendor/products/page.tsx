import { db } from "@/lib/db";
import { redirect } from "next/navigation";
import { requireUserPage } from "@/lib/auth_guard";
import { formatMoney } from "@/lib/constants";
import { StatusBadge, DashNav, DashShell } from "@/components/ui";
import { AddProductForm, ProductRowActions } from "./product-form";

export const dynamic = "force-dynamic";
export const metadata = { title: "Vendor Products" };

export default async function VendorProducts() {
  const session = await requireUserPage("/vendor/products");
  const vendor = await db.vendorProfile.findUnique({ where: { userId: session.user.id } });
  if (!vendor) redirect("/onboarding?type=vendor");

  const [products, cats] = await Promise.all([
    db.product.findMany({
      where: { vendorProfileId: vendor.id },
      orderBy: { createdAt: "desc" },
      include: { category: true, inventory: true, images: { take: 1, orderBy: { sortOrder: "asc" } } },
    }),
    db.productCategory.findMany({ orderBy: { name: "asc" } }),
  ]);

  return (
    <DashShell
      nav={<DashNav base={`${vendor.businessName} — vendor`} active="/vendor/products" items={[
        { href: "/vendor", label: "Overview" },
        { href: "/vendor/products", label: "Products" },
        { href: "/vendor/orders", label: "Orders" },
        { href: "/vendor/earnings", label: "Earnings & withdrawals" },
        { href: "/messages", label: "Messages" },
      ]} />}
      active="/vendor/products"
      base="Vendor"
      title="Products"
    >
      {vendor.status !== "APPROVED" ? (
        <div className="card-il p-6 bg-amber-50 border-amber-200 text-sm text-slate-600">Your shop must be approved before publishing products.</div>
      ) : (
        <AddProductForm categories={cats.map((c) => ({ id: c.id, name: c.name }))} />
      )}

      <h2 className="text-lg font-bold text-navy-900 mt-8 mb-3">All products ({products.length})</h2>
      <div className="card-il overflow-x-auto">
        <table className="w-full text-sm min-w-[640px]">
          <thead>
            <tr className="text-left text-xs uppercase tracking-wide text-slate-500 border-b border-slate-200">
              <th className="px-4 py-2.5">Product</th>
              <th className="px-4 py-2.5">Category</th>
              <th className="px-4 py-2.5">Price</th>
              <th className="px-4 py-2.5">Stock</th>
              <th className="px-4 py-2.5">Status</th>
              <th className="px-4 py-2.5"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {products.length === 0 && <tr><td colSpan={6} className="px-4 py-6 text-center text-slate-500">No products yet — add your first above.</td></tr>}
            {products.map((p) => (
              <tr key={p.id} className="hover:bg-brand-50/50">
                <td className="px-4 py-2.5">
                  <div className="flex items-center gap-2">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={p.images[0]?.url ?? "/img/placeholder.svg"} alt="" className="w-9 h-9 rounded object-cover bg-brand-50" />
                    <span className="font-semibold text-navy-900">{p.title}</span>
                  </div>
                </td>
                <td className="px-4 py-2.5 text-slate-500">{p.category.name}</td>
                <td className="px-4 py-2.5 font-semibold text-navy-900">{formatMoney(p.price)}</td>
                <td className="px-4 py-2.5">{p.inventory?.quantity ?? 0}</td>
                <td className="px-4 py-2.5"><StatusBadge status={p.status} /></td>
                <td className="px-4 py-2.5 text-right">
                  <ProductRowActions productId={p.id} status={p.status} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </DashShell>
  );
}
