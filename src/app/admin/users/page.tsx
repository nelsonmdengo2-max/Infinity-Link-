import { db } from "@/lib/db";
import { requireUserPage } from "@/lib/auth_guard";
import { StatusBadge, DashNav, DashShell } from "@/components/ui";
import { UserRoleButtons } from "./user-actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Users & Vendors" };

export default async function AdminUsers() {
  await requireUserPage("/admin/users");
  const users = await db.user.findMany({
    orderBy: { createdAt: "desc" },
    take: 50,
    include: { roles: { include: { role: true } }, vendorProfile: true, professionalProfile: true },
  });

  return (
    <DashShell
      nav={<DashNav base="Infinity Link administration" active="/admin/users" items={[
        { href: "/admin", label: "Overview" },
        { href: "/admin/approvals", label: "Approvals" },
        { href: "/admin/users", label: "Users & vendors" },
        { href: "/admin/commission-rules", label: "Commission rules" },
        { href: "/admin/finance", label: "Finance" },
      ]} />}
      active="/admin/users"
      base="Admin"
      title="Users & Roles"
    >
      <p className="text-sm text-slate-500 mb-4">One account can hold multiple business roles (customer + vendor + professional). Assign or remove roles below.</p>
      <div className="card-il overflow-x-auto">
        <table className="w-full text-sm min-w-[720px]">
          <thead>
            <tr className="text-left text-xs uppercase tracking-wide text-slate-500 border-b border-slate-200">
              <th className="px-4 py-2.5">Name</th>
              <th className="px-4 py-2.5">Email</th>
              <th className="px-4 py-2.5">Roles</th>
              <th className="px-4 py-2.5">Business</th>
              <th className="px-4 py-2.5">Status</th>
              <th className="px-4 py-2.5">Manage</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {users.map((u) => (
              <tr key={u.id}>
                <td className="px-4 py-2.5 font-semibold text-navy-900">{u.name}</td>
                <td className="px-4 py-2.5 text-slate-500">{u.email}</td>
                <td className="px-4 py-2.5">
                  <span className="flex flex-wrap gap-1">
                    {u.roles.map((ur) => (
                      <span key={ur.roleId} className="chip-il bg-brand-50 text-brand-700">{ur.role.name}</span>
                    ))}
                  </span>
                </td>
                <td className="px-4 py-2.5 text-xs text-slate-500">
                  {u.vendorProfile ? `Shop: ${u.vendorProfile.businessName} (${u.vendorProfile.status})` : u.professionalProfile ? `Pro: ${u.professionalProfile.displayName} (${u.professionalProfile.status})` : "—"}
                </td>
                <td className="px-4 py-2.5"><StatusBadge status={u.status} /></td>
                <td className="px-4 py-2.5"><UserRoleButtons userId={u.id} currentStatus={u.status} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </DashShell>
  );
}
