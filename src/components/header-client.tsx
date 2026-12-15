'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Bell, ChevronDown, Menu, X } from 'lucide-react';
import { cn } from '@/lib/utils';

export type NavLink = { href: string; label: string };

export function HeaderMobile({ nav, userLinks, loginHref, registerLabel }: { nav: NavLink[]; userLinks: NavLink[]; loginHref: string; registerLabel: string }) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  return (
    <div className="lg:hidden">
      <button
        type="button"
        aria-label="Open menu"
        aria-expanded={open}
        onClick={() => setOpen(true)}
        className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-700 hover:bg-slate-100"
      >
        <Menu className="h-5 w-5" />
      </button>
      {open && (
        <div className="fixed inset-0 z-50">
          <button type="button" aria-label="Close menu" className="absolute inset-0 bg-slate-900/50" onClick={() => setOpen(false)} />
          <div className="absolute inset-y-0 right-0 w-72 max-w-[85vw] overflow-y-auto bg-white p-5 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <span className="text-sm font-bold text-navy">MENU</span>
              <button type="button" aria-label="Close menu" onClick={() => setOpen(false)} className="flex h-9 w-9 items-center justify-center rounded-lg hover:bg-slate-100">
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex flex-col gap-1">
              {nav.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    'rounded-lg px-3 py-2.5 text-sm font-medium',
                    pathname === item.href ? 'bg-brand/10 text-brand' : 'text-slate-700 hover:bg-slate-100',
                  )}
                >
                  {item.label}
                </Link>
              ))}
            </nav>
            <div className="mt-4 border-t border-slate-200 pt-4">
              {userLinks.map((item) => (
                <Link key={item.href} href={item.href} className="block rounded-lg px-3 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-100">
                  {item.label}
                </Link>
              ))}
            </div>
            <div className="mt-4 border-t border-slate-200 pt-4">
              <Link href={loginHref} className="block rounded-lg px-3 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-100">
                Log In
              </Link>
              <Link href="/register" className="mt-2 block rounded-lg bg-accent px-3 py-2.5 text-center text-sm font-semibold text-white hover:bg-accent-dark">
                {registerLabel}
              </Link>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function UserMenu({ name, links }: { name: string; links: NavLink[] }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="menu"
        className="flex h-10 items-center gap-1.5 rounded-lg border border-slate-200 px-3 text-sm font-semibold text-slate-700 hover:border-brand hover:text-brand"
      >
        <span className="max-w-[120px] truncate">{name}</span>
        <ChevronDown className="h-4 w-4" />
      </button>
      {open && (
        <>
          <button type="button" aria-label="Close menu" className="fixed inset-0 z-40 cursor-default" onClick={() => setOpen(false)} />
          <div className="absolute right-0 z-50 mt-2 w-56 rounded-xl border border-slate-200 bg-white p-2 shadow-lg" role="menu">
            {links.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                role="menuitem"
                onClick={() => setOpen(false)}
                className="block rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
              >
                {link.label}
              </Link>
            ))}
            <div className="my-1 border-t border-slate-100" />
            <Link href="/logout" role="menuitem" className="block rounded-lg px-3 py-2 text-sm font-medium text-rose-600 hover:bg-rose-50">
              Log Out
            </Link>
          </div>
        </>
      )}
    </div>
  );
}

export function NotifBell({ initialCount, href, label }: { initialCount: number; href: string; label: string }) {
  const [count, setCount] = useState(initialCount);

  useEffect(() => {
    let alive = true;
    const tick = async () => {
      try {
        const res = await fetch('/api/notifications/count', { cache: 'no-store' });
        if (!res.ok) return;
        const data = (await res.json()) as { count?: number };
        if (alive && typeof data.count === 'number') setCount(data.count);
      } catch {
        // network hiccup: keep previous count
      }
    };
    const id = setInterval(tick, 30000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, []);

  return (
    <Link href={href} aria-label={label} className="relative flex h-10 w-10 items-center justify-center rounded-lg text-slate-700 hover:bg-slate-100">
      <Bell className="h-5 w-5" />
      {count > 0 && (
        <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold text-white">
          {count > 9 ? '9+' : count}
        </span>
      )}
    </Link>
  );
}
