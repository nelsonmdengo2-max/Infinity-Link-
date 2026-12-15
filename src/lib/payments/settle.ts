import { Prisma } from '@prisma/client';
import { db } from '@/lib/prisma';
import { resolveCommissionRate, postLedgerEntries } from '@/lib/ledger';
import { notify } from '@/lib/notify';
import { newIdempotencyKey } from '@/lib/ids';
import { formatTZS } from '@/lib/money';

/**
 * Settles a CONFIRMED payment intent.
 *
 * - For orders: Payment row, order -> PAID, per-vendor CommissionSnapshot
 *   (basis = items subtotal, never delivery fee), balanced ledger posting,
 *   inventory decrement and notifications.
 * - For bookings: Payment row, booking -> CONFIRMED, CommissionSnapshot on the
 *   agreed amount with the booking commission rate, balanced ledger posting.
 *
 * Idempotent: if the intent is already CONFIRMED the function returns the
 * stored result without posting anything again.
 */
export async function settlePaymentIntent(intentId: string): Promise<{ alreadySettled: boolean }> {
  const intent = await db.paymentIntent.findUnique({
    where: { id: intentId },
    include: {
      order: {
        include: {
          vendorOrders: {
            include: { items: { include: { product: { select: { categoryId: true } } } }, vendorProfile: true },
          },
        },
      },
      booking: { include: { professional: true } },
    },
  });
  if (!intent) throw new Error('Payment intent not found');
  if (intent.status === 'CONFIRMED') return { alreadySettled: true };

  if (intent.orderId && intent.order) {
    const order = intent.order;
    const amount = new Prisma.Decimal(intent.amount);

    const result = await db.$transaction(async (tx) => {
      await tx.paymentIntent.update({ where: { id: intent.id }, data: { status: 'CONFIRMED' } });
      await tx.payment.create({
        data: {
          intentId: intent.id,
          amount: amount.toFixed(2),
          status: 'CONFIRMED',
          provider: intent.provider,
          paidAt: new Date(),
        },
      });
      await tx.order.update({
        where: { id: order.id },
        data: { status: 'PAID', paymentStatus: 'PAID' },
      });
      await tx.orderStatusHistory.create({
        data: { orderId: order.id, status: 'PAID', note: `Payment ${intent.reference} confirmed` },
      });

      let commissionTotal = new Prisma.Decimal(0);
      let vendorCredits = new Prisma.Decimal(0);

      for (const vendorOrder of order.vendorOrders) {
        const subtotal = new Prisma.Decimal(vendorOrder.subtotal);
        const deliveryFee = new Prisma.Decimal(vendorOrder.deliveryFee);
        const firstCategory = vendorOrder.items.find((i) => i.product)?.product?.categoryId ?? null;
        const rate = await resolveCommissionRate('PRODUCT', {
          vendorProfileId: vendorOrder.vendorProfileId,
          categoryId: firstCategory,
        });
        const commission = subtotal.mul(rate).toFixed(2);
        const net = subtotal.minus(commission);
        const vendorNetWithDelivery = net.plus(deliveryFee);

        await tx.commissionSnapshot.create({
          data: {
            orderId: order.id,
            vendorProfileId: vendorOrder.vendorProfileId,
            basis: 'ORDER_ITEM_SUBTOTAL',
            grossAmount: subtotal.toFixed(2),
            commissionRate: rate.toFixed(4),
            commissionAmount: commission,
            netAmount: net.toFixed(2),
          },
        });

        commissionTotal = commissionTotal.add(commission);
        vendorCredits = vendorCredits.add(vendorNetWithDelivery);

        await notify(tx, {
          userId: vendorOrder.vendorProfile.userId,
          type: 'ORDER_PAID',
          title: `New paid order ${vendorOrder.subOrderNumber}`,
          body: `Payment confirmed. Sub-order total ${formatTZS(subtotal.plus(deliveryFee))}. Process it from your vendor panel.`,
          link: '/vendor/orders',
        });
      }

      const discount = new Prisma.Decimal(order.discount);
      const entries: Array<{ accountCode: string; side: 'DEBIT' | 'CREDIT'; amount: Prisma.Decimal }> = [
        { accountCode: 'PAYMENT_CLEARING', side: 'DEBIT', amount },
        { accountCode: 'VENDOR_PAYABLE', side: 'CREDIT', amount: vendorCredits },
        { accountCode: 'PLATFORM_COMMISSION', side: 'CREDIT', amount: commissionTotal },
      ];
      if (discount.gt(0)) {
        // Platform-funded discount keeps the posting balanced.
        entries.push({ accountCode: 'PAYMENT_FEES', side: 'DEBIT', amount: discount });
      }
      await postLedgerEntries(tx, {
        reference: `LT-${intent.reference}`,
        description: `Payment received for order ${order.orderNumber}`,
        relatedOrderId: order.id,
        entries,
      });

      // Decrement inventory and flag out-of-stock products.
      for (const vendorOrder of order.vendorOrders) {
        for (const item of vendorOrder.items) {
          if (!item.productId) continue;
          const inventory = await tx.inventory.findUnique({ where: { productId: item.productId } });
          if (!inventory) continue;
          const newQty = Math.max(0, inventory.quantity - item.quantity);
          await tx.inventory.update({ where: { id: inventory.id }, data: { quantity: newQty } });
          await tx.inventoryMovement.create({
            data: { inventoryId: inventory.id, delta: -item.quantity, reason: `Order ${order.orderNumber}` },
          });
          if (newQty === 0) {
            await tx.product.update({ where: { id: item.productId }, data: { status: 'OUT_OF_STOCK' } });
          }
        }
      }

      await notify(tx, {
        userId: order.userId,
        type: 'ORDER_PAID',
        title: `Payment confirmed for ${order.orderNumber}`,
        body: 'Your payment was received. Vendors will start processing your order shortly.',
        link: `/dashboard/orders/${order.id}`,
      });

      return { orderId: order.id };
    });

    return { alreadySettled: false, ...result } as { alreadySettled: boolean };
  }

  if (intent.bookingId && intent.booking) {
    const booking = intent.booking;
    const amount = new Prisma.Decimal(intent.amount);
    const rate = new Prisma.Decimal(booking.commissionRate);
    const commission = amount.mul(rate);
    const net = amount.minus(commission);

    await db.$transaction(async (tx) => {
      await tx.paymentIntent.update({ where: { id: intent.id }, data: { status: 'CONFIRMED' } });
      await tx.payment.create({
        data: {
          intentId: intent.id,
          amount: amount.toFixed(2),
          status: 'CONFIRMED',
          provider: intent.provider,
          paidAt: new Date(),
        },
      });
      await tx.booking.update({
        where: { id: booking.id },
        data: {
          status: 'CONFIRMED',
          commissionAmount: commission.toFixed(2),
          professionalEarning: net.toFixed(2),
        },
      });
      await tx.jobUpdate.create({
        data: { bookingId: booking.id, status: 'CONFIRMED', note: `Payment ${intent.reference} confirmed` },
      });

      await tx.commissionSnapshot.create({
        data: {
          bookingId: booking.id,
          professionalProfileId: booking.professionalProfileId,
          basis: 'BOOKING_AGREED_AMOUNT',
          grossAmount: amount.toFixed(2),
          commissionRate: rate.toFixed(4),
          commissionAmount: commission.toFixed(2),
          netAmount: net.toFixed(2),
        },
      });

      await postLedgerEntries(tx, {
        reference: `LT-${intent.reference}`,
        description: `Payment received for booking ${booking.bookingNumber}`,
        relatedBookingId: booking.id,
        entries: [
          { accountCode: 'PAYMENT_CLEARING', side: 'DEBIT', amount },
          { accountCode: 'PROFESSIONAL_PAYABLE', side: 'CREDIT', amount: net },
          { accountCode: 'PLATFORM_COMMISSION', side: 'CREDIT', amount: commission },
        ],
      });

      await notify(tx, {
        userId: booking.professional.userId,
        type: 'BOOKING_PAID',
        title: `Booking ${booking.bookingNumber} paid`,
        body: `Payment confirmed. Expected earning after 15% commission: ${formatTZS(net)}. Start the job when ready.`,
        link: '/pro/jobs',
      });
      await notify(tx, {
        userId: booking.customerId,
        type: 'BOOKING_PAID',
        title: `Booking ${booking.bookingNumber} confirmed`,
        body: 'Your payment was received and the booking is confirmed with the professional.',
        link: '/account',
      });
    });

    return { alreadySettled: false };
  }

  throw new Error('Payment intent is not linked to an order or booking');
}

/** Creates a payment intent for a booking payment (Pay Now flow). */
export async function createBookingPaymentIntent(bookingId: string): Promise<string> {
  const booking = await db.booking.findUnique({ where: { id: bookingId } });
  if (!booking) throw new Error('Booking not found');
  const reference = `ILB-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
  const intent = await db.paymentIntent.create({
    data: {
      reference,
      amount: new Prisma.Decimal(booking.agreedAmount).toFixed(2),
      currency: 'TZS',
      provider: 'MOCK',
      status: 'CREATED',
      bookingId: booking.id,
      idempotencyKey: newIdempotencyKey(`booking-${booking.id}`),
    },
  });
  return intent.reference;
}
