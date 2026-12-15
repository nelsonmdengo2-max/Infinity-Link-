import Link from 'next/link';
import { ShoppingBag, Truck } from 'lucide-react';
import { getT } from '@/lib/i18n';
import { db } from '@/lib/prisma';
import { getSession } from '@/lib/auth';
import { formatTZS, moneyNum } from '@/lib/money';
import { deliveryFeeForRegion } from '@/lib/constants';
import { Prisma } from '@prisma/client';
import { EmptyState } from '@/components/empty-state';
import { LinkButton } from '@/components/ui/button';
import { PageSkeleton } from '@/components/page-skeleton';
import { CheckoutForm, type SavedAddress } from './checkout-form';

export const metadata = { title: 'Checkout' };

export default async function CheckoutPage() {
  const [t, session] = await Promise.all([getT(), getSession()]);
  if (!session) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16">
        <EmptyState
          icon={ShoppingBag}
          title="Log in to check out"
          description="You need an account to place orders."
          action={
            <LinkButton href="/login?next=%2Fcheckout" variant="accent">
              {t('nav.login')}
            </LinkButton>
          }
        />
      </div>
    );
  }

  const [cart, addresses] = await Promise.all([
    db.cart.findUnique({
      where: { userId: session.user.id },
      include: {
        items: {
          include: {
            product: { include: { vendorProfile: { include: { shop: true } }, inventory: true } },
          },
        },
      },
    }),
    db.address.findMany({ where: { userId: session.user.id }, orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }] }),
  ]);

  if (!cart || cart.items.length === 0) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16">
        <EmptyState
          icon={ShoppingBag}
          title={t('cart.empty')}
          description="Add products to your cart before checking out."
          action={
            <LinkButton href="/products" variant="accent">
              {t('cart.continue')}
            </LinkButton>
          }
        />
      </div>
    );
  }

  // Group by vendor and compute totals.
  const groups = new Map<
    string,
    { vendorName: string; items: Array<{ title: string; qty: number; lineTotal: number }>; subtotal: number; delivery: number }
  >();
  for (const item of cart.items) {
    const key = item.product.vendorProfileId;
    const entry =
      groups.get(key) ??
      {
        vendorName: item.product.vendorProfile.shop?.name ?? item.product.vendorProfile.businessName,
        items: [],
        subtotal: 0,
        delivery: 0,
      };
    const lineTotal = moneyNum(item.product.price) * item.quantity;
    entry.items.push({ title: item.product.title, qty: item.quantity, lineTotal });
    entry.subtotal += lineTotal;
    groups.set(key, entry);
  }
  // Delivery fee is provisional until the region is chosen; show the Dar es Salaam rate per vendor.
  const defaultRegion = addresses.find((a) => a.isDefault)?.region ?? 'Dar es Salaam';
  for (const entry of groups.values()) {
    entry.delivery = deliveryFeeForRegion(defaultRegion);
  }

  const subtotal = [...groups.values()].reduce((acc, g) => acc + g.subtotal, 0);
  const deliveryTotal = [...groups.values()].reduce((acc, g) => acc + g.delivery, 0);
  const savedAddresses: SavedAddress[] = addresses.map((a) => ({
    id: a.id,
    label: a.label,
    region: a.region,
    city: a.city,
    street: a.street,
    building: a.building,
    isDefault: a.isDefault,
  }));

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 lg:py-14">
      <nav className="text-xs text-slate-500" aria-label="Breadcrumb">
        <Link href="/cart" className="hover:text-brand">
          {t('cart.title')}
        </Link>
        <span className="mx-2">/</span>
        <span className="text-slate-700">{t('checkout.title')}</span>
      </nav>
      <h1 className="mt-3 text-2xl font-bold text-navy sm:text-3xl">{t('checkout.title')}</h1>

      <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_380px]">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <h2 className="mb-4 flex items-center gap-2 text-base font-bold text-navy">
            <Truck className="h-5 w-5 text-accent" aria-hidden="true" /> {t('checkout.address')}
          </h2>
          <CheckoutForm addresses={savedAddresses} defaultRegion={defaultRegion} />
        </div>

        <aside className="space-y-4">
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm lg:sticky lg:top-24">
            <h2 className="text-sm font-bold uppercase tracking-wide text-slate-500">{t('checkout.items')}</h2>
            <ul className="mt-4 space-y-4">
              {[...groups.values()].map((group, i) => (
                <li key={i} className="rounded-lg bg-slate-50 p-3">
                  <p className="text-xs font-bold text-navy">{group.vendorName}</p>
                  <ul className="mt-2 space-y-1 text-sm text-slate-600">
                    {group.items.map((item) => (
                      <li key={item.title} className="flex justify-between gap-3">
                        <span className="min-w-0 truncate">
                          {item.title} <span className="text-slate-400">x{item.qty}</span>
                        </span>
                        <span className="shrink-0 font-medium text-slate-800">{formatTZS(item.lineTotal)}</span>
                      </li>
                    ))}
                  </ul>
                  <p className="mt-2 flex justify-between text-xs text-slate-500">
                    <span>Delivery</span>
                    <span>{formatTZS(group.delivery)}</span>
                  </p>
                </li>
              ))}
            </ul>
            <dl className="mt-4 space-y-2 border-t border-slate-100 pt-4 text-sm">
              <div className="flex justify-between">
                <dt className="text-slate-500">{t('cart.subtotal')}</dt>
                <dd className="font-semibold text-slate-900">{formatTZS(subtotal)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">{t('cart.deliveryFee')}</dt>
                <dd className="font-semibold text-slate-900">{formatTZS(deliveryTotal)}</dd>
              </div>
              <div className="flex justify-between border-t border-slate-100 pt-3 text-base">
                <dt className="font-bold text-navy">{t('cart.grandTotal')}</dt>
                <dd className="font-bold text-navy">{formatTZS(subtotal + deliveryTotal)}</dd>
              </div>
            </dl>
            <p className="mt-3 text-xs leading-5 text-slate-400">
              Final totals, including any coupon discount and the delivery fee for your selected region, are confirmed
              when your order is created. You will pay on the next screen through the secure payment gateway.
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}

export function Loading() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-10">
      <PageSkeleton />
    </div>
  );
}
