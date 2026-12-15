import Link from 'next/link';
import { ShoppingBag, TicketPercent, Trash2 } from 'lucide-react';
import { getT } from '@/lib/i18n';
import { db } from '@/lib/prisma';
import { getSession } from '@/lib/auth';
import { formatTZS, moneyNum } from '@/lib/money';
import { deliveryFeeForRegion } from '@/lib/constants';
import { Prisma } from '@prisma/client';
import { applyCartCouponAction } from '@/lib/actions/checkout';
import { updateCartItemAction, removeCartItemAction, clearCartAction } from '@/lib/actions/cart';
import { EmptyState } from '@/components/empty-state';
import { Button, LinkButton } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/form';
import { PageSkeleton } from '@/components/page-skeleton';

export const metadata = { title: 'Shopping Cart' };

function one(value: string | string[] | undefined): string {
  return Array.isArray(value) ? (value[0] ?? '') : (value ?? '');
}

export default async function CartPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [t, sp, session] = await Promise.all([getT(), searchParams, getSession()]);

  if (!session) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16">
        <EmptyState
          icon={ShoppingBag}
          title={t('cart.empty')}
          description="Log in to see your cart and check out."
          action={
            <LinkButton href="/login?next=%2Fcart" variant="accent">
              {t('nav.login')}
            </LinkButton>
          }
        />
      </div>
    );
  }

  const couponParam = one(sp.coupon).toUpperCase();
  const cart = await db.cart.findUnique({
    where: { userId: session.user.id },
    include: {
      items: {
        include: {
          product: {
            include: { inventory: true, vendorProfile: { include: { shop: true } }, images: { take: 1, orderBy: { sortOrder: 'asc' } } },
          },
        },
        orderBy: { product: { title: 'asc' } },
      },
    },
  });

  if (!cart || cart.items.length === 0) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16">
        <EmptyState
          icon={ShoppingBag}
          title={t('cart.empty')}
          description={t('cart.empty.desc')}
          action={
            <LinkButton href="/products" variant="accent">
              {t('cart.continue')}
            </LinkButton>
          }
        />
      </div>
    );
  }

  // Group items by vendor.
  const groups = new Map<string, { vendorName: string; vendorSlug: string; items: typeof cart.items }>();
  for (const item of cart.items) {
    const key = item.product.vendorProfileId;
    const entry = groups.get(key) ?? {
      vendorName: item.product.vendorProfile.shop?.name ?? item.product.vendorProfile.businessName,
      vendorSlug: item.product.vendorProfile.shop?.slug ?? item.product.vendorProfile.slug,
      items: [],
    };
    entry.items.push(item);
    groups.set(key, entry);
  }

  const subtotal = cart.items.reduce(
    (acc, item) => acc.add(new Prisma.Decimal(item.product.price).mul(item.quantity)),
    new Prisma.Decimal(0),
  );

  // Coupon preview (Dar es Salaam assumed for the estimate shown on this page).
  let coupon: { code: string; type: string; value: Prisma.Decimal } | null = null;
  let discount = new Prisma.Decimal(0);
  if (couponParam) {
    const found = await db.coupon.findUnique({ where: { code: couponParam } });
    if (found && found.active) {
      coupon = { code: found.code, type: found.type, value: new Prisma.Decimal(found.value) };
      discount =
        coupon.type === 'PERCENT' ? subtotal.mul(coupon.value).div(100) : Prisma.Decimal.min(subtotal, coupon.value);
    }
  }

  const deliveryEstimate = deliveryFeeForRegion('Dar es Salaam') * groups.size;
  const grandTotal = subtotal.plus(deliveryEstimate).minus(discount);
  const stockWarning = cart.items.some((i) => i.product.inventory && i.product.inventory.quantity < i.quantity);

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 lg:py-14">
      <h1 className="text-2xl font-bold text-navy sm:text-3xl">{t('cart.title')}</h1>
      {stockWarning && (
        <p className="mt-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-800">
          Some items in your cart exceed the available stock. Reduce the quantity to continue.
        </p>
      )}

      <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_360px]">
        <div className="space-y-6">
          {[...groups.entries()].map(([vendorId, group]) => (
            <section key={vendorId} className="rounded-xl border border-slate-200 bg-white shadow-sm">
              <header className="flex items-center justify-between border-b border-slate-100 px-5 py-3">
                <div>
                  <p className="text-xs uppercase tracking-wide text-slate-400">{t('cart.byVendor')}</p>
                  <Link href={`/shop/${group.vendorSlug}`} className="text-sm font-bold text-navy hover:text-brand">
                    {group.vendorName}
                  </Link>
                </div>
              </header>
              <ul className="divide-y divide-slate-100">
                {group.items.map((item) => {
                  const product = item.product;
                  const stock = product.inventory?.quantity ?? 99;
                  return (
                    <li key={item.id} className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:p-5">
                      <span className="h-20 w-20 shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-slate-100">
                        {product.images[0] ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={product.images[0].url} alt={product.title} className="h-full w-full object-cover" />
                        ) : (
                          <span className="flex h-full w-full items-center justify-center text-2xl font-bold text-slate-300">IL</span>
                        )}
                      </span>
                      <div className="min-w-0 flex-1">
                        <Link href={`/products/${product.slug}`} className="text-sm font-semibold text-slate-900 hover:text-brand">
                          {product.title}
                        </Link>
                        <p className="mt-0.5 text-sm text-slate-500">{formatTZS(product.price)} each</p>
                        {stock < item.quantity && (
                          <p className="mt-1 text-xs font-semibold text-rose-600">Only {stock} left in stock</p>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        <form action={updateCartItemAction} className="flex items-center gap-2">
                          <input type="hidden" name="itemId" value={item.id} />
                          <Input
                            type="number"
                            name="quantity"
                            min={0}
                            max={Math.max(1, stock)}
                            defaultValue={item.quantity}
                            aria-label={`Quantity for ${product.title}`}
                            className="h-9 w-20"
                          />
                          <Button type="submit" variant="subtle" size="sm">
                            Update
                          </Button>
                        </form>
                        <form action={removeCartItemAction}>
                          <input type="hidden" name="itemId" value={item.id} />
                          <Button type="submit" variant="ghost" size="sm" aria-label={`${t('cart.remove')} ${product.title}`}>
                            <Trash2 className="h-4 w-4 text-rose-600" aria-hidden="true" />
                            <span className="sr-only">{t('cart.remove')}</span>
                          </Button>
                        </form>
                      </div>
                      <p className="min-w-[110px] text-right text-sm font-bold text-navy">
                        {formatTZS(moneyNum(product.price) * item.quantity)}
                      </p>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}

          <form action={clearCartAction}>
            <Button type="submit" variant="ghost" size="sm" className="text-rose-600 hover:bg-rose-50">
              <Trash2 className="h-4 w-4" aria-hidden="true" /> Clear cart
            </Button>
          </form>
        </div>

        {/* Summary */}
        <aside className="space-y-4">
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm lg:sticky lg:top-24">
            <h2 className="text-sm font-bold uppercase tracking-wide text-slate-500">Order summary</h2>
            <dl className="mt-4 space-y-2.5 text-sm">
              <div className="flex justify-between">
                <dt className="text-slate-500">{t('cart.subtotal')}</dt>
                <dd className="font-semibold text-slate-900">{formatTZS(subtotal)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">{t('cart.deliveryFee')} (est.)</dt>
                <dd className="font-semibold text-slate-900">{formatTZS(deliveryEstimate)}</dd>
              </div>
              {coupon && (
                <div className="flex justify-between text-emerald-700">
                  <dt>
                    {t('cart.discount')} ({coupon.code})
                  </dt>
                  <dd className="font-semibold">- {formatTZS(discount)}</dd>
                </div>
              )}
              <div className="flex justify-between border-t border-slate-100 pt-3 text-base">
                <dt className="font-bold text-navy">{t('cart.grandTotal')}</dt>
                <dd className="font-bold text-navy">{formatTZS(grandTotal)}</dd>
              </div>
            </dl>
            <p className="mt-2 text-xs text-slate-400">
              Delivery per vendor: {formatTZS(deliveryFeeForRegion('Dar es Salaam'))} in Dar es Salaam. Exact fees are
              calculated for your region at checkout.
            </p>
            <LinkButton href="/checkout" variant="accent" size="lg" className="mt-5 w-full">
              {t('cart.checkout')}
            </LinkButton>
            <Link href="/products" className="mt-3 block text-center text-sm font-semibold text-brand hover:underline">
              {t('cart.continue')}
            </Link>
          </div>

          <form action={applyCartCouponAction} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="flex items-center gap-2 text-sm font-bold uppercase tracking-wide text-slate-500">
              <TicketPercent className="h-4 w-4 text-accent" aria-hidden="true" /> Coupon
            </h2>
            <Field label="Coupon code" htmlFor="cart-coupon">
              <Input id="cart-coupon" name="couponCode" placeholder="SAVE10" defaultValue={coupon?.code ?? ''} />
            </Field>
            <Button type="submit" variant="outline" size="sm" className="w-full">
              Apply coupon
            </Button>
          </form>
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
