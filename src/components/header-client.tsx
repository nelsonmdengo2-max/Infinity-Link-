'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Bell, ChevronDown, LoaderCircle, Menu, X } from 'lucide-react';
import { cn } from '@/lib/utils';

export type NavLink = { href: string; label: string };

export function HeaderMobile({ nav, userLinks, loginHref, registerLabel }: { nav: NavLink[]; userLinks: NavLink[]; loginHref: string; registerLabel: string }) {
  const [open, setOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const pathname = usePathname();

  return (
    <div className="lg:hidden">
      <button
        type="button"
        aria-label={open ? 'Close navigation menu' : 'Open navigation menu'}
        aria-expanded={open}
        aria-controls="mobile-navigation-panel"
        onClick={() => setOpen((current) => !current)}
        className="relative z-[101] flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-800 shadow-sm hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-brand"
      >
        {open ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
      </button>

      {open && (
        <div className="fixed inset-0 z-[100] lg:hidden">
          <button
            type="button"
            aria-label="Close navigation menu"
            className="absolute inset-0 h-full w-full bg-slate-950/60"
            onClick={() => setOpen(false)}
          />
          <aside
            id="mobile-navigation-panel"
            role="dialog"
            aria-modal="true"
            aria-label="Main navigation"
            className="absolute inset-y-0 right-0 flex w-[min(88vw,360px)] max-w-[88vw] flex-col overflow-y-auto bg-white shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <span className="text-base font-bold text-navy">INFINITY LINK</span>
              <button type="button" aria-label="Close navigation menu" onClick={() => setOpen(false)} className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-700 hover:bg-slate-100">
                <X className="h-6 w-6" />
              </button>
            </div>

            <form action="/products" role="search" className="border-b border-slate-100 p-4">
              <label htmlFor="mobile-menu-search" className="sr-only">Search products, shops and professionals</label>
              <div className="flex gap-2">
                <input id="mobile-menu-search" name="q" type="search" placeholder="Search products, shops..." className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-brand focus:ring-2 focus:ring-brand/20" />
                <button type="submit" className="rounded-lg bg-accent px-4 py-2.5 text-sm font-semibold text-white hover:bg-accent-dark">Search</button>
              </div>
            </form>

            <nav aria-label="Mobile navigation" className="flex flex-col gap-1 p-4">
              <p className="px-3 pb-1 text-xs font-bold uppercase tracking-wider text-slate-400">Explore</p>
              {nav.map((item) => (
                <Link key={item.href} href={item.href} onClick={() => setOpen(false)} className={cn('rounded-lg px-3 py-3 text-sm font-semibold', pathname === item.href ? 'bg-brand/10 text-brand' : 'text-slate-700 hover:bg-slate-100')}>
                  {item.label}
                </Link>
              ))}
            </nav>

            {userLinks.length > 0 ? (
              <div className="border-t border-slate-200 p-4">
                <p className="px-3 pb-1 text-xs font-bold uppercase tracking-wider text-slate-400">My account</p>
                {userLinks.map((item) => (
                  <Link key={item.href} href={item.href} onClick={() => setOpen(false)} className="block rounded-lg px-3 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-100">{item.label}</Link>
                ))}
                <Link href="/logout" onClick={() => { setLoggingOut(true); setOpen(false); }} aria-disabled={loggingOut} className="mt-1 flex items-center gap-2 rounded-lg px-3 py-3 text-sm font-semibold text-rose-600 hover:bg-rose-50">{loggingOut && <LoaderCircle className="h-4 w-4 animate-spin" />} {loggingOut ? "Signing out..." : "Log Out"}</Link>
              </div>
            ) : (
              <div className="mt-auto border-t border-slate-200 p-4">
                <Link href={loginHref} onClick={() => setOpen(false)} className="block rounded-lg border border-slate-300 px-3 py-3 text-center text-sm font-semibold text-slate-700 hover:bg-slate-50">Log In</Link>
                <Link href="/register" onClick={() => setOpen(false)} className="mt-2 block rounded-lg bg-accent px-3 py-3 text-center text-sm font-semibold text-white hover:bg-accent-dark">{registerLabel}</Link>
              </div>
            )}
          </aside>
        </div>
      )}
    </div>
  );
}

export function UserMenu({ name, links }: { name: string; links: NavLink[] }) {
  const [open, setOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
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
            <Link href="/logout" role="menuitem" aria-disabled={loggingOut} onClick={() => setLoggingOut(true)} className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-rose-600 hover:bg-rose-50">
              {loggingOut && <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />}
              {loggingOut ? "Signing out..." : "Log Out"}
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
