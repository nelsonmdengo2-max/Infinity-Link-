import { requireUser } from '@/lib/auth';
import { DashShell } from '@/components/dashboard/dash-shell';
import type { SidebarItem } from '@/components/dashboard/sidebar';

const ITEMS: SidebarItem[] = [
  { href: '/dashboard', label: 'Overview', icon: 'overview' },
  { href: '/dashboard/orders', label: 'My Orders', icon: 'orders' },
  { href: '/dashboard/bookings', label: 'My Bookings', icon: 'bookings' },
  { href: '/dashboard/quotations', label: 'My Quotations', icon: 'quotations' },
  { href: '/dashboard/wishlist', label: 'Wishlist', icon: 'wishlist' },
  { href: '/dashboard/addresses', label: 'Addresses', icon: 'addresses' },
  { href: '/dashboard/payments', label: 'Payment History', icon: 'payments' },
  { href: '/dashboard/reviews', label: 'My Reviews', icon: 'reviews' },
  { href: '/dashboard/messages', label: 'Messages', icon: 'messages' },
  { href: '/dashboard/notifications', label: 'Notifications', icon: 'notifications' },
  { href: '/dashboard/settings', label: 'Settings', icon: 'settings' },
];

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const session = await requireUser('/dashboard');
  return (
    <DashShell items={ITEMS} basePath="/dashboard" title="My Account" subtitle={session.user.name}>
      {children}
    </DashShell>
  );
}
