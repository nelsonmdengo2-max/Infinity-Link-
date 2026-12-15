'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  BarChart3,
  Bell,
  BookOpen,
  Calendar,
  CreditCard,
  FileText,
  FolderTree,
  Layers,
  LayoutDashboard,
  LifeBuoy,
  ListChecks,
  MapPin,
  Menu,
  MessageSquare,
  Package,
  Receipt,
  ScrollText,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Store,
  Truck,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { cn } from '@/lib/utils';

export type SidebarItem = { href: string; label: string; icon?: string };

const ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  overview: LayoutDashboard,
  orders: ShoppingBag,
  bookings: Calendar,
  quotations: FileText,
  wishlist: BookOpen,
  addresses: MapPin,
  payments: CreditCard,
  reviews: StarIcon,
  notifications: Bell,
  messages: MessageSquare,
  settings: Settings,
  shop: Store,
  products: Package,
  customers: Users,
  commissions: Receipt,
  earnings: BarChart3,
  withdrawals: Wallet,
  services: LifeBuoy,
  requests: ListChecks,
  invitations: FileText,
  jobs: Truck,
  users: Users,
  vendors: Store,
  professionals: ShieldCheck,
  rules: ScrollText,
  refunds: Receipt,
  ledger: Layers,
  categories: FolderTree,
  platform: Settings,
  audit: ScrollText,
};

function StarIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M12 17.27 18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21z" />
    </svg>
  );
}

export function DashSidebar({
  items,
  basePath,
  title,
  subtitle,
}: {
  items: SidebarItem[];
  basePath: string;
  title: string;
  subtitle?: string;
}) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();

  const isActive = (href: string) => {
    if (href === basePath) return pathname === basePath;
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  const nav = (
    <nav className="flex flex-col gap-0.5" aria-label={`${title} navigation`}>
      {items.map((item) => {
        const Icon = ICONS[item.icon ?? 'overview'] ?? LayoutDashboard;
        const active = isActive(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={() => setOpen(false)}
            aria-current={active ? 'page' : undefined}
            className={cn(
              'flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
              active ? 'bg-navy text-white' : 'text-slate-600 hover:bg-slate-100 hover:text-navy',
            )}
          >
            <Icon className="h-4 w-4 shrink-0" />
            <span className="truncate">{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );

  return (
    <>
      {/* Mobile bar */}
      <div className="mb-4 flex items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-3 lg:hidden">
        <div className="min-w-0">
          <p className="truncate text-sm font-bold text-navy">{title}</p>
          {subtitle && <p className="truncate text-xs text-slate-500">{subtitle}</p>}
        </div>
        <button
          type="button"
          aria-label="Open dashboard menu"
          aria-expanded={open}
          onClick={() => setOpen(true)}
          className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-700 hover:bg-slate-100"
        >
          <Menu className="h-5 w-5" />
        </button>
      </div>

      {open && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button type="button" aria-label="Close dashboard menu" className="absolute inset-0 bg-slate-900/50" onClick={() => setOpen(false)} />
          <div className="absolute inset-y-0 left-0 w-72 max-w-[85vw] overflow-y-auto bg-white p-4 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <p className="text-sm font-bold text-navy">{title}</p>
                {subtitle && <p className="text-xs text-slate-500">{subtitle}</p>}
              </div>
              <button
                type="button"
                aria-label="Close dashboard menu"
                onClick={() => setOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-lg hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {nav}
          </div>
        </div>
      )}

      {/* Desktop sidebar */}
      <aside className="hidden w-60 shrink-0 lg:block">
        <div className="sticky top-24 rounded-xl border border-slate-200 bg-white p-3">
          <div className="mb-3 border-b border-slate-100 px-2 pb-3">
            <p className="text-sm font-bold text-navy">{title}</p>
            {subtitle && <p className="truncate text-xs text-slate-500">{subtitle}</p>}
          </div>
          {nav}
        </div>
      </aside>
    </>
  );
}
