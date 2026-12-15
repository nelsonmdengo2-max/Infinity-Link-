'use server';

import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { db } from '@/lib/prisma';
import { requireUser } from '@/lib/auth';
import { deliveryFeeForRegion } from '@/lib/constants';
import { toDecimalString } from '@/lib/money';
import { newPaymentReference, newIdempotencyKey, nextOrderNumber, subOrderNumber } from '@/lib/ids';
import { settlePaymentIntent } from '@/lib/payments/settle';
import { notify } from '@/lib/notify';
import { isRedirectError } from '@/lib/utils';

export type CheckoutState = { error?: string };

function str(formData: FormData, key: string): string {
  return String(formData.get(key) ?? '').trim();
}

export async function checkoutAction(_prev: CheckoutState, formData: FormData): Promise<CheckoutState> {
  let session;
  try {
    session = await requireUser('/checkout');
  } catch (e) {
    if (isRedirectError(e)) throw e;
    return { error: 'Please log in to check out.' };
  }

  const schema = z.object({
    recipientName: z.string().min(2, 'Enter the recipient name'),
    phone: z.string().min(7, 'Enter a valid phone number'),
    region: z.string().min(2, 'Choose a region'),
    city: z.string().min(2, 'Enter your city'),
    street: z.string().min(4, 'Enter your street or area'),
  });

  // A saved address overrides the manual fields when provided.
  const savedAddressId = str(formData, 'savedAddress');
  let savedAddress: { label: string; region: string; city: string; street: string | null } | null = null;
  if (savedAddressId) {
    const row = await db.address.findUnique({ where: { id: savedAddressId } });
    if (row && row.userId === session.user.id) savedAddress = row;
  }

  const parsed = schema.safeParse({
    recipientName: str(formData, 'recipientName') || (savedAddress ? session.user.name : ''),
    phone: str(formData, 'phone') || session.user.phone || '',
    region: savedAddress?.region ?? str(formData, 'region'),
    city: savedAddress?.city ?? str(formData, 'city'),
    street: savedAddress?.street ?? str(formData, 'street'),
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? 'Please check the delivery details.' };
  }

  const couponCode = str(formData, 'couponCode').toUpperCase();

  const cart = await db.cart.findUnique({
    where: { userId: session.user.id },
    include: {
      items: {
        include: {
          product: { include: { inventory: true, vendorProfile: { include: { shop: true } } } },
        },
      },
    },
  });
  if (!cart || cart.items.length === 0) {
    return { error: 'Your cart is empty.' };
  }
  const outOfStock = cart.items.find((i) => i.product.status !== 'PUBLISHED' || (i.product.inventory && i.product.inventory.quantity < i.quantity));
  if (outOfStock) {
    return { error: `Not enough stock for ${outOfStock.product.title}.` };
  }

  // Validate coupon once, reuse in transaction.
  let coupon: { id: string; type: string; value: Prisma.Decimal } | null = null;
  let discount = new Prisma.Decimal(0);
  if (couponCode) {
    const found = await db.coupon.findUnique({ where: { code: couponCode } });
    if (!found || !found.active) return { error: `Coupon ${couponCode} is not valid.` };
    coupon = { id: found.id, type: found.type, value: new Prisma.Decimal(found.value) };
  }

  const region = parsed.data.region;
  const itemsSubtotal = cart.items.reduce(
    (acc, item) => acc.add(new Prisma.Decimal(item.product.price).mul(item.quantity)),
    new Prisma.Decimal(0),
  );
  const deliveryTotal = cart.items.reduce((acc, item) => acc + deliveryFeeForRegion(region), 0);

  if (coupon) {
    discount =
      coupon.type === 'PERCENT'
        ? itemsSubtotal.mul(coupon.value).div(100)
        : Prisma.Decimal.min(itemsSubtotal, coupon.value);
  }

  const total = itemsSubtotal.plus(deliveryTotal).minus(discount);
  const orderNumber = await nextOrderNumber();
  const reference = newPaymentReference();

  try {
    await db.$transaction(async (tx) => {
      const order = await tx.order.create({
        data: {
          orderNumber,
          userId: session.user.id,
          status: 'PENDING_PAYMENT',
          subtotal: itemsSubtotal.toFixed(2),
          deliveryFee: deliveryTotal.toFixed(2),
          discount: discount.toFixed(2),
          total: total.toFixed(2),
          currency: 'TZS',
          paymentStatus: 'UNPAID',
          recipientName: parsed.data.recipientName,
          phone: parsed.data.phone,
          region,
          city: parsed.data.city,
          street: parsed.data.street,
          couponCode: coupon ? couponCode : null,
        },
      });

      await tx.orderStatusHistory.create({
        data: { orderId: order.id, status: 'PENDING_PAYMENT', note: 'Order created, awaiting payment' },
      });

      // Group items per vendor.
      const byVendor = new Map<string, typeof cart.items>();
      for (const item of cart.items) {
        const list = byVendor.get(item.product.vendorProfileId) ?? [];
        list.push(item);
        byVendor.set(item.product.vendorProfileId, list);
      }

      let vendorIndex = 1;
      for (const [vendorProfileId, vendorItems] of byVendor) {
        const vendorSubtotal = vendorItems.reduce(
          (acc, item) => acc.add(new Prisma.Decimal(item.product.price).mul(item.quantity)),
          new Prisma.Decimal(0),
        );
        const vendorDelivery = deliveryFeeForRegion(region);
        const vendorOrder = await tx.vendorOrder.create({
          data: {
            orderId: order.id,
            vendorProfileId,
            subOrderNumber: subOrderNumber(orderNumber, vendorIndex),
            status: 'PENDING',
            subtotal: vendorSubtotal.toFixed(2),
            deliveryFee: vendorDelivery.toFixed(2),
            fulfillmentStatus: 'UNFULFILLED',
            deliveryMethod: 'VENDOR_MANAGED',
          },
        });
        for (const item of vendorItems) {
          await tx.orderItem.create({
            data: {
              vendorOrderId: vendorOrder.id,
              productId: item.productId,
              title: item.product.title,
              unitPrice: new Prisma.Decimal(item.product.price).toFixed(2),
              quantity: item.quantity,
              total: new Prisma.Decimal(item.product.price).mul(item.quantity).toFixed(2),
            },
          });
        }
        await tx.delivery.create({
          data: {
            vendorOrderId: vendorOrder.id,
            method: 'VENDOR_MANAGED',
            zone: region,
            fee: toDecimalString(vendorDelivery),
            status: 'AWAITING_ASSIGNMENT',
          },
        });
        vendorIndex += 1;
      }

      if (coupon) {
        await tx.discountUsage.create({
          data: { couponId: coupon.id, userId: session.user.id },
        });
      }

      await tx.paymentIntent.create({
        data: {
          reference,
          amount: total.toFixed(2),
          currency: 'TZS',
          provider: 'MOCK',
          status: 'CREATED',
          orderId: order.id,
          idempotencyKey: newIdempotencyKey(`order-${order.id}`),
        },
      });
    });
  } catch (e) {
    if (isRedirectError(e)) throw e;
    return { error: 'Could not create your order. Please try again.' };
  }

  revalidatePath('/cart');
  redirect(`/checkout/pay/${reference}`);
}

export async function paySuccessAction(formData: FormData): Promise<void> {
  await requireUser('/checkout');
  const reference = str(formData, 'reference');

  const intent = await db.paymentIntent.findUnique({ where: { reference } });
  if (!intent) redirect('/dashboard');
  if (intent.status === 'CONFIRMED') redirect(settledDestination(intent.orderId, intent.bookingId));

  await db.paymentIntent.update({
    where: { id: intent.id },
    data: { status: 'SENT', rawResponse: { simulated: 'success', at: new Date().toISOString() } },
  });
  await settlePaymentIntent(intent.id);
  revalidatePath('/dashboard');
  revalidatePath('/vendor');
  revalidatePath('/pro-dashboard');
  redirect(settledDestination(intent.orderId, intent.bookingId));
}

export async function payFailAction(formData: FormData): Promise<void> {
  const session = await requireUser('/checkout');
  const reference = str(formData, 'reference');

  const intent = await db.paymentIntent.findUnique({
    where: { reference },
    include: { order: true, booking: true },
  });
  if (!intent) redirect('/dashboard');

  if (intent.status === 'CREATED' || intent.status === 'SENT') {
    await db.paymentIntent.update({
      where: { id: intent.id },
      data: { status: 'FAILED', rawResponse: { simulated: 'failure', at: new Date().toISOString() } },
    });
    const userId =
      intent.order?.userId ??
      intent.booking?.customerId ??
      session.user.id;
    await notify(db, {
      userId,
      type: 'PAYMENT_FAILED',
      title: 'Payment failed',
      body: `Payment ${intent.reference} failed. You can retry from your dashboard.`,
      link: intent.orderId ? `/checkout/pay/${intent.reference}` : `/dashboard/bookings/${intent.bookingId ?? ''}`,
    });
  }
  redirect(`/checkout/pay/${reference}?failed=1`);
}

function settledDestination(orderId: string | null, bookingId: string | null): string {
  if (orderId) return `/dashboard/orders/${orderId}`;
  if (bookingId) return `/dashboard/bookings/${bookingId}`;
  return '/dashboard';
}

export async function applyCartCouponAction(formData: FormData): Promise<void> {
  const code = str(formData, 'couponCode').toUpperCase();
  if (!code) redirect('/cart');
  redirect(`/cart?coupon=${encodeURIComponent(code)}`);
}

export async function retryPaymentAction(formData: FormData): Promise<void> {
  await requireUser();
  const reference = str(formData, 'reference');
  const intent = await db.paymentIntent.findUnique({ where: { reference } });
  if (!intent) redirect('/dashboard');
  if (intent.status === 'CONFIRMED') redirect(settledDestination(intent.orderId, intent.bookingId));
  if (intent.status === 'FAILED' || intent.status === 'EXPIRED') {
    await db.paymentIntent.update({ where: { id: intent.id }, data: { status: 'CREATED' } });
  }
  redirect(`/checkout/pay/${intent.reference}`);
}
