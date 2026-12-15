import { Settings } from 'lucide-react';
import { db } from '@/lib/prisma';
import { getSession } from '@/lib/auth';
import { formatDate } from '@/lib/utils';

export const metadata = { title: 'Settings' };

export default async function DashboardSettingsPage() {
  const session = await getSession();
  if (!session) return null;

  const user = await db.user.findUnique({
    where: { id: session.user.id },
    select: { name: true, email: true, phone: true, status: true, createdAt: true, emailVerified: true, roles: { include: { role: { select: { name: true } } } } },
  });
  if (!user) return null;

  const roles = user.roles.map((r) => r.role.name).join(', ');

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-center gap-2">
          <Settings className="h-5 w-5 text-brand" aria-hidden="true" />
          <h2 className="text-lg font-bold text-navy">Account details</h2>
        </div>
        <dl className="mt-4 grid gap-4 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-slate-500">Full name</dt>
            <dd className="font-semibold text-navy">{user.name}</dd>
          </div>
          <div>
            <dt className="text-slate-500">Email</dt>
            <dd className="font-semibold text-navy">
              {user.email} {user.emailVerified && '✓'}
            </dd>
          </div>
          <div>
            <dt className="text-slate-500">Phone</dt>
            <dd className="font-semibold text-navy">{user.phone ?? '—'}</dd>
          </div>
          <div>
            <dt className="text-slate-500">Roles</dt>
            <dd className="font-semibold text-navy">{roles}</dd>
          </div>
          <div>
            <dt className="text-slate-500">Status</dt>
            <dd className="font-semibold text-navy">{user.status}</dd>
          </div>
          <div>
            <dt className="text-slate-500">Member since</dt>
            <dd className="font-semibold text-navy">{formatDate(user.createdAt)}</dd>
          </div>
        </dl>
        <p className="mt-4 text-sm text-slate-500">
          To update your profile, manage payouts and see security details, open the{' '}
          <a href="/account" className="font-semibold text-brand hover:underline">
            full account page
          </a>
          .
        </p>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="text-lg font-bold text-navy">Preferences</h2>
        <p className="mt-2 text-sm text-slate-600">
          Language (English / Kiswahili) can be switched anytime using the EN / SW buttons in the site header — your choice is remembered
          across visits.
        </p>
        <p className="mt-2 text-sm text-slate-600">All prices are shown in Tanzanian Shillings (TZS) with delivery fees and commissions shown up front.</p>
      </section>
    </div>
  );
}
