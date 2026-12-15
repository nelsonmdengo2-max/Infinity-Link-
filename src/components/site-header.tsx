import Link from 'next/link';
import { ShoppingBag } from 'lucide-react';
import { getT, getLang } from '@/lib/i18n';
import { getSession } from '@/lib/auth';
import { db } from '@/lib/prisma';
import { setLanguage } from '@/lib/actions/lang';
import { LogoWordmark } from '@/components/logo';
import { HeaderMobile, NotifBell, UserMenu, type NavLink } from '@/components/header-client';
import { cn } from '@/lib/utils';

export async function SiteHeader() {
  const [t, lang, session] = await Promise.all([getT(), getLang(), getSession()]);

  let cartCount = 0;
  let unreadCount = 0;
  if (session) {
    const [items, unread] = await Promise.all([
      db.cartItem.count({ where: { cart: { userId: session.user.id } } }),
      db.notification.count({ where: { userId: session.user.id, readAt: null } }),
    ]);
    cartCount = items;
    unreadCount = unread;
  }

  const browseNav: NavLink[] = [
    { href: '/products', label: t('nav.products') },
    { href: '/professionals', label: t('nav.professionals') },
    { href: '/shops', label: t('nav.shops') },
    { href: '/request-quote', label: t('common.requestQuote') },
  ];
  const categoryNav: NavLink[] = [
    { href: '/products?category=glass', label: t('nav.cat.glass') },
    { href: '/products?category=aluminium', label: t('nav.cat.aluminium') },
    { href: '/products?category=alcobond', label: t('nav.cat.alcobond') },
    { href: '/products?category=systems', label: t('nav.cat.systems') },
    { href: '/products', label: t('nav.more') },
  ];

  const userLinks: NavLink[] = [];
  if (session) {
    userLinks.push({ href: '/dashboard', label: t('nav.dashboard') });
    if (session.roles.includes('VENDOR')) userLinks.push({ href: '/vendor', label: t('nav.vendorPanel') });
    if (session.roles.includes('PROFESSIONAL')) userLinks.push({ href: '/pro-dashboard', label: t('nav.proPanel') });
    if (['SUPER_ADMIN', 'FINANCE_ADMIN', 'SUPPORT_ADMIN', 'MODERATOR'].some((r) => session.roles.includes(r))) {
      userLinks.push({ href: '/admin', label: t('nav.adminPanel') });
    }
  }

  const langButton = (value: 'en' | 'sw', label: string) => (
    <form action={setLanguage} key={value}>
      <input type="hidden" name="lang" value={value} />
      <button
        type="submit"
        className={cn(
          'rounded-md px-2 py-1 text-xs font-bold transition-colors',
          lang === value ? 'bg-navy text-white' : 'text-slate-600 hover:bg-slate-100',
        )}
      >
        {label}
      </button>
    </form>
  );

  return (
    // No backdrop-blur here: backdrop-filter turns this header into the containing
    // block for position:fixed descendants, which trapped the mobile nav overlay
    // (fixed inset-0) inside the 64px header strip so the menu appeared not to open.
    <header className="sticky top-0 z-40 border-b border-slate-200 bg-white">
      <div className="mx-auto flex h-16 w-full min-w-0 max-w-7xl items-center gap-2 px-2.5 sm:gap-4 sm:px-4">
        <Link href="/" aria-label="INFINITY LINK home" className="shrink-0">
          <LogoWordmark compact />
        </Link>

        <form action="/products" className="hidden min-w-0 flex-1 md:block" role="search">
          <div className="relative">
            <input
              type="search"
              name="q"
              placeholder={t('search.placeholder')}
              className="h-10 w-full rounded-lg border border-slate-300 bg-slate-50 pl-4 pr-16 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand/20"
            />
            <button type="submit" className="absolute right-1 top-1 h-8 rounded-md bg-navy px-3 text-xs font-semibold text-white hover:bg-navy-dark">
              {t('common.search')}
            </button>
          </div>
        </form>

        <div className="ml-auto flex min-w-0 shrink items-center gap-1 sm:gap-2">
          <div className="flex items-center rounded-lg border border-slate-200 p-0.5" aria-label={t('lang.switch')}>
            {langButton('en', 'EN')}
            {langButton('sw', 'SW')}
          </div>

          {session && <NotifBell initialCount={unreadCount} href="/dashboard/notifications" label={t('nav.notifications')} />}

          <Link href="/cart" aria-label={t('nav.cart')} className="relative flex h-10 w-10 items-center justify-center rounded-lg text-slate-700 hover:bg-slate-100">
            <ShoppingBag className="h-5 w-5" />
            {cartCount > 0 && (
              <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-accent px-1 text-[10px] font-bold text-white">
                {cartCount > 9 ? '9+' : cartCount}
              </span>
            )}
          </Link>

          {session ? (
            <UserMenu name={session.user.name} links={userLinks} />
          ) : (
            <div className="hidden items-center gap-2 sm:flex">
              <Link href="/login" className="rounded-lg px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100">
                {t('nav.login')}
              </Link>
              <Link href="/register" className="rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-white hover:bg-accent-dark">
                {t('nav.register')}
              </Link>
            </div>
          )}

          <HeaderMobile nav={[...browseNav, ...categoryNav]} userLinks={userLinks} loginHref="/login" registerLabel={t('nav.register')} />
        </div>
      </div>

      <div className="hidden border-t border-slate-100 md:block">
        <nav className="mx-auto flex max-w-7xl items-center gap-1 px-4" aria-label="Categories">
          {categoryNav.map((item) => (
            <Link key={item.label} href={item.href} className="rounded-lg px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-navy">
              {item.label}
            </Link>
          ))}
          <span className="mx-2 h-4 w-px bg-slate-200" aria-hidden="true" />
          {browseNav.map((item) => (
            <Link key={item.href} href={item.href} className="rounded-lg px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-navy">
              {item.label}
            </Link>
          ))}
        </nav>
      </div>
    </header>
  );
}
