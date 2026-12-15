import { redirect } from 'next/navigation';
import { getSession } from '@/lib/auth';

export const metadata = { title: 'My Quotations' };

export default async function QuotationsRedirectPage() {
  const session = await getSession();
  if (!session) redirect('/login?next=%2Fdashboard%2Fquotations');
  redirect('/dashboard/quotations');
}
