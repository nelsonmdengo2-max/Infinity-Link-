import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import { cookies } from 'next/headers';
import './globals.css';
import { getLang } from '@/lib/i18n';
import { sw } from '@/dictionaries/sw';
import { LanguageProvider } from '@/components/lang-provider';
import { SiteHeader } from '@/components/site-header';
import { SiteFooter } from '@/components/site-footer';

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  display: 'swap',
  fallback: ['system-ui', 'arial'],
});

export const metadata: Metadata = {
  title: {
    default: 'INFINITY LINK - Shop Online, Get Expert Installation, Build Better',
    template: '%s | INFINITY LINK',
  },
  description:
    'INFINITY LINK is Tanzania\u2019s marketplace for glass, aluminium, Alcobond and construction materials, plus verified professional installation services.',
  icons: {
    icon: [{ url: '/brand-icon.png', type: 'image/png', sizes: 'any' }],
    shortcut: '/brand-icon.png',
    apple: '/brand-icon.png',
  },
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const lang = await getLang();
  const overlay = lang === 'sw' ? sw : {};
  return (
    <html lang={lang}>
      <body className={`${inter.variable} font-sans`}>
        <LanguageProvider lang={lang} overlay={overlay}>
          <div className="flex min-h-screen flex-col">
            <SiteHeader />
            <main className="flex-1">{children}</main>
            <SiteFooter />
          </div>
        </LanguageProvider>
      </body>
    </html>
  );
}
