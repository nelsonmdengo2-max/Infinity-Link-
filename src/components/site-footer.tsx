import Link from 'next/link';
import { Mail, MapPin, Phone } from 'lucide-react';
import { getT } from '@/lib/i18n';
import { Logo } from '@/components/logo';

export async function SiteFooter() {
  const t = await getT();
  return (
    <footer className="mt-auto border-t border-slate-200 bg-navy text-slate-300">
      <div className="mx-auto max-w-7xl px-4 py-12">
        <div className="grid gap-10 md:grid-cols-4">
          <div className="md:col-span-2">
            <div className="flex items-center gap-2.5">
              <Logo size={40} />
              <div>
                <p className="text-base font-bold tracking-wide text-white">INFINITY LINK</p>
                <p className="text-xs text-slate-400">Shop Online - Get Expert Installation - Build Better</p>
              </div>
            </div>
            <p className="mt-4 max-w-md text-sm leading-6 text-slate-400">{t('footer.tagline')}</p>
            <div className="mt-5 space-y-2 text-sm text-slate-400">
              <p className="flex items-center gap-2">
                <MapPin className="h-4 w-4 text-accent" aria-hidden="true" /> Mikocheni B, Dar es Salaam, Tanzania
              </p>
              <p className="flex items-center gap-2">
                <Phone className="h-4 w-4 text-accent" aria-hidden="true" /> +255 700 000 000
              </p>
              <p className="flex items-center gap-2">
                <Mail className="h-4 w-4 text-accent" aria-hidden="true" /> support@infinitylink.co.tz
              </p>
            </div>
          </div>

          <div>
            <h3 className="text-sm font-semibold uppercase tracking-wider text-white">{t('footer.shop')}</h3>
            <ul className="mt-4 space-y-2 text-sm">
              <li><Link href="/products" className="hover:text-accent">{t('nav.products')}</Link></li>
              <li><Link href="/professionals" className="hover:text-accent">{t('nav.professionals')}</Link></li>
              <li><Link href="/shops" className="hover:text-accent">{t('nav.shops')}</Link></li>
              <li><Link href="/request-quote" className="hover:text-accent">{t('common.requestQuote')}</Link></li>
            </ul>
          </div>

          <div>
            <h3 className="text-sm font-semibold uppercase tracking-wider text-white">{t('footer.company')}</h3>
            <ul className="mt-4 space-y-2 text-sm">
              <li><Link href="/register?role=vendor" className="hover:text-accent">{t('footer.becomeVendor')}</Link></li>
              <li><Link href="/register?role=professional" className="hover:text-accent">{t('footer.becomePro')}</Link></li>
              <li><Link href="/#how-it-works" className="hover:text-accent">{t('section.how')}</Link></li>
              <li><Link href="/login" className="hover:text-accent">{t('nav.login')}</Link></li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-col items-center justify-between gap-3 border-t border-white/10 pt-6 text-xs text-slate-500 sm:flex-row">
          <p>&copy; {new Date().getFullYear()} INFINITY LINK. {t('footer.rights')}</p>
          <p>Commission: products 10% / services 15% - registration always free</p>
        </div>
      </div>
    </footer>
  );
}
