import Link from 'next/link';
import { Facebook, Instagram, Linkedin, Youtube, Mail, MapPin, Phone, ArrowUpRight, Store, HardHat, ShoppingBag } from 'lucide-react';
import { getT } from '@/lib/i18n';
import { Logo } from '@/components/logo';

const socialLinks = [
  { label: 'Facebook', href: 'https://www.facebook.com/', Icon: Facebook },
  { label: 'Instagram', href: 'https://www.instagram.com/', Icon: Instagram },
  { label: 'LinkedIn', href: 'https://www.linkedin.com/', Icon: Linkedin },
  { label: 'YouTube', href: 'https://www.youtube.com/', Icon: Youtube },
];

export async function SiteFooter() {
  const t = await getT();
  return (
    <footer className="mt-auto border-t border-white/10 bg-[#081A30] text-slate-300">
      <div className="mx-auto max-w-7xl px-4 py-12 md:py-14">
        <div className="grid gap-10 md:grid-cols-4">
          <div className="md:col-span-2">
            <span className="inline-flex items-center rounded-xl bg-white px-3.5 py-2.5">
              <Logo height={64} />
            </span>
            <p className="mt-4 max-w-md text-sm leading-6 text-slate-400">{t('footer.tagline')}</p>
            <div className="mt-5 space-y-2.5 text-sm text-slate-400">
              <p className="flex items-center gap-2"><MapPin className="h-4 w-4 text-teal-300" aria-hidden="true" /> Tanzania</p>
              <p className="flex items-center gap-2"><Phone className="h-4 w-4 text-teal-300" aria-hidden="true" /> Contact our support team</p>
              <p className="flex items-center gap-2"><Mail className="h-4 w-4 text-teal-300" aria-hidden="true" /> Customer support</p>
            </div>
            <div className="mt-6">
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-slate-300">Follow Infinity Link</p>
              <div className="mt-3 flex items-center gap-2.5">
                {socialLinks.map(({ label, href, Icon }) => (
                  <a key={label} href={href} target="_blank" rel="noreferrer" aria-label={label} title={label}
                    className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-slate-300 transition hover:-translate-y-0.5 hover:border-teal-300/50 hover:bg-teal-300/10 hover:text-teal-200">
                    <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
                  </a>
                ))}
              </div>
            </div>
          </div>
          <div>
            <h3 className="text-sm font-semibold uppercase tracking-wider text-white">{t('footer.shop')}</h3>
            <ul className="mt-4 space-y-3 text-sm">
              <li><Link href="/products" className="transition hover:text-teal-200">{t('nav.products')}</Link></li>
              <li><Link href="/professionals" className="transition hover:text-teal-200">{t('nav.professionals')}</Link></li>
              <li><Link href="/shops" className="transition hover:text-teal-200">{t('nav.shops')}</Link></li>
              <li><Link href="/request-quote" className="transition hover:text-teal-200">{t('common.requestQuote')}</Link></li>
            </ul>
          </div>
          <div>
            <h3 className="text-sm font-semibold uppercase tracking-wider text-white">{t('footer.company')}</h3>
            <ul className="mt-4 space-y-3 text-sm">
              <li><Link href="/about" className="transition hover:text-teal-200">About Infinity Link</Link></li>
              <li><Link href="/#how-it-works" className="transition hover:text-teal-200">{t('section.how')}</Link></li>
              <li><Link href="/login" className="transition hover:text-teal-200">{t('nav.login')}</Link></li>
            </ul>
          </div>
        </div>

        <section className="mt-11 rounded-3xl border border-white/10 bg-gradient-to-r from-white/[0.07] to-teal-300/[0.08] p-6 md:p-8">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-teal-200">Grow with Infinity Link</p>
              <h3 className="mt-2 text-xl font-bold text-white md:text-2xl">Turn your skills and business into new opportunities.</h3>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-400">Join our marketplace and connect with customers looking for trusted products, services and professionals.</p>
            </div>
            <div className="grid gap-2 sm:grid-cols-3 lg:min-w-[510px]">
              <Link href="/register?role=vendor" className="inline-flex items-center justify-center gap-2 rounded-xl bg-teal-300 px-4 py-3 text-sm font-bold text-[#08243A] shadow-lg shadow-teal-950/20 transition hover:bg-teal-200">
                <Store className="h-4 w-4" /> Join as Vendor <ArrowUpRight className="h-4 w-4" />
              </Link>
              <Link href="/register?role=professional" className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/10 px-4 py-3 text-sm font-bold text-white transition hover:bg-white/15">
                <HardHat className="h-4 w-4" /> Join as Professional <ArrowUpRight className="h-4 w-4" />
              </Link>
              <Link href="/register?role=customer" className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/10 px-4 py-3 text-sm font-bold text-white transition hover:bg-white/15">
                <ShoppingBag className="h-4 w-4" /> Join as Customer <ArrowUpRight className="h-4 w-4" />
              </Link>
            </div>
          </div>
        </section>

        <div className="mt-9 flex flex-col items-center justify-between gap-3 border-t border-white/10 pt-6 text-xs text-slate-500 sm:flex-row">
          <p>&copy; {new Date().getFullYear()} INFINITY LINK. {t('footer.rights')}</p>
          <p>Free registration · Products & services marketplace</p>
        </div>
      </div>
    </footer>
  );
}
