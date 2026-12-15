'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { db } from '@/lib/prisma';
import { requireUser } from '@/lib/auth';
import { notify } from '@/lib/notify';
import { VENDOR_ORDER_STATUS, ORDER_STATUS } from '@/lib/constants';

function str(formData: FormData, key: string): string {
  return String(formData.get(key) ?? '').trim();
}

/** Recomputes the parent order status from its vendor sub-orders. */
export async function syncParentOrderStatus(orderId: string): Promise<void> {
  const order = await db.order.findUnique({ where: { id: orderId }, include: { vendorOrders: true } });
  if (!order) return;
  const statuses = order.vendorOrders.map((vo) => vo.status);

  let status = order.status;
  if (statuses.length > 0 && statuses.every((s) => s === VENDOR_ORDER_STATUS.DELIVERED)) {
    status = ORDER_STATUS.COMPLETED;
  } else if (statuses.length > 0 && statuses.every((s) => s === VENDOR_ORDER_STATUS.DELIVERED || s === VENDOR_ORDER_STATUS.CANCELLED)) {
    status = statuses.some((s) => s === VENDOR_ORDER_STATUS.DELIVERED) ? ORDER_STATUS.PARTIALLY_FULFILLED : ORDER_STATUS.CANCELLED;
  } else if (statuses.some((s) => s === VENDOR_ORDER_STATUS.DELIVERED)) {
    status = ORDER_STATUS.PARTIALLY_FULFILLED;
  } else if (statuses.some((s) => s === VENDOR_ORDER_STATUS.PROCESSING || s === VENDOR_ORDER_STATUS.SHIPPED)) {
    status = ORDER_STATUS.PROCESSING;
  }
  if (status !== order.status) {
    await db.order.update({ where: { id: order.id }, data: { status } });
  }
}

/** Customer confirms delivery of a vendor sub-order that has been shipped. */
export async function confirmDeliveryAction(formData: FormData): Promise<void> {
  const session = await requireUser('/dashboard/orders');
  const vendorOrderId = str(formData, 'vendorOrderId');

  const vendorOrder = await db.vendorOrder.findUnique({
    where: { id: vendorOrderId },
    include: { order: true, vendorProfile: true, delivery: true },
  });
  if (!vendorOrder || vendorOrder.order.userId !== session.user.id) redirect('/dashboard/orders');
  if (vendorOrder.status !== VENDOR_ORDER_STATUS.SHIPPED) redirect(`/dashboard/orders/${vendorOrder.orderId}?error=state`);

  await db.$transaction(async (tx) => {
    await tx.vendorOrder.update({
      where: { id: vendorOrder.id },
      data: { status: VENDOR_ORDER_STATUS.DELIVERED, fulfillmentStatus: 'FULFILLED' },
    });
    await tx.orderStatusHistory.create({
      data: { orderId: vendorOrder.orderId, status: VENDOR_ORDER_STATUS.DELIVERED, note: `Customer confirmed delivery of ${vendorOrder.subOrderNumber}` },
    });
    if (vendorOrder.delivery) {
      await tx.delivery.update({
        where: { id: vendorOrder.delivery.id },
        data: { status: 'DELIVERED' },
      });
      await tx.deliveryTrackingEvent.create({
        data: { deliveryId: vendorOrder.delivery.id, status: 'DELIVERED', note: 'Confirmed received by customer' },
      });
    }
    await notify(tx, {
      userId: vendorOrder.vendorProfile.userId,
      type: 'ORDER_DELIVERED',
      title: `Delivery confirmed for ${vendorOrder.subOrderNumber}`,
      body: 'The customer confirmed delivery. Thank you for fulfilling the order.',
      link: '/vendor/orders',
    });
  });

  await syncParentOrderStatus(vendorOrder.orderId);
  revalidatePath(`/dashboard/orders/${vendorOrder.orderId}`);
  revalidatePath('/vendor/orders');
  redirect(`/dashboard/orders/${vendorOrder.orderId}?delivered=1`);
}
