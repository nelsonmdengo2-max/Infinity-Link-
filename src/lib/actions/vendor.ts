'use server';

import { Prisma } from '@prisma/client';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { db } from '@/lib/prisma';
import { requireApprovedVendor, requireUser } from '@/lib/auth';
import { notify, audit } from '@/lib/notify';
import { uniqueProductSlug } from '@/lib/ids';
import { svgDataUri } from '@/lib/svg';
import { toDecimalString, parseAmountOrNull } from '@/lib/money';
import { VENDOR_ORDER_TRANSITIONS, PRODUCT_STATUS, VENDOR_ORDER_STATUS } from '@/lib/constants';
import { vendorAvailableBalance } from '@/lib/ledger';
import { isRedirectError } from '@/lib/utils';
import { syncParentOrderStatus } from '@/lib/actions/orders';

export type VendorState = { error?: string; success?: string };

function str(formData: FormData, key: string): string {
  return String(formData.get(key) ?? '').trim();
}

function backWithError(path: string, message: string): never {
  const sep = path.includes('?') ? '&' : '?';
  redirect(`${path}${sep}error=${encodeURIComponent(message)}`);
}

// ---------------------------------------------------------------------------
// SHOP
// ---------------------------------------------------------------------------

export async function updateShopAction(_prev: VendorState, formData: FormData): Promise<VendorState> {
  const vendor = await requireApprovedVendor();
  const description = str(formData, 'description').slice(0, 4000);
  const address = str(formData, 'address');
  const city = str(formData, 'city');
  const region = str(formData, 'region');
  const methods = formData.getAll('deliveryMethods').map(String).filter(Boolean);

  const hours: Array<{ weekday: number; openTime: string; closeTime: string }> = [];
  for (let day = 0; day < 7; day++) {
    const open = str(formData, `open-${day}`);
    const close = str(formData, `close-${day}`);
    if (open && close && open < close) {
      hours.push({ weekday: day, openTime: open, closeTime: close });
    }
  }

  try {
    await db.$transaction(async (tx) => {
      await tx.shop.update({
        where: { vendorProfileId: vendor.id },
        data: {
          description: description || null,
          deliveryMethods: methods.length > 0 ? methods : ['VENDOR_MANAGED'],
          hours: {
            deleteMany: {},
            create: hours,
          },
        },
      });
      await tx.vendorProfile.update({
        where: { id: vendor.id },
        data: { description: description || null, address: address || null, city: city || null, region: region || null },
      });
    });
  } catch (e) {
    if (isRedirectError(e)) throw e;
    return { error: 'Could not update your shop. Please try again.' };
  }
  revalidatePath('/vendor/shop');
  revalidatePath(`/shop/${vendor.slug}`);
  return { success: 'Shop updated.' };
}

// ---------------------------------------------------------------------------
// PRODUCTS
// ---------------------------------------------------------------------------

export async function saveProductAction(_prev: VendorState, formData: FormData): Promise<VendorState> {
  let vendor;
  try {
    vendor = await requireApprovedVendor();
  } catch (e) {
    if (isRedirectError(e)) throw e;
    return { error: 'Your shop must be approved before you can manage products.' };
  }

  const productId = str(formData, 'productId');
  const intent = str(formData, 'intent') || 'draft';
  const title = str(formData, 'title');
  const categoryId = str(formData, 'categoryId');
  const priceRaw = parseAmountOrNull(formData.get('price'));
  const compareRaw = parseAmountOrNull(formData.get('compareAtPrice'));
  const sku = str(formData, 'sku').toUpperCase();
  const stockRaw = Number(str(formData, 'stock') || '0');
  const stock = Number.isFinite(stockRaw) ? Math.max(0, Math.floor(stockRaw)) : 0;
  const description = str(formData, 'description').slice(0, 4000);
  const keys = formData.getAll('specKey').map((v) => String(v).trim());
  const values = formData.getAll('specValue').map((v) => String(v).trim());

  if (title.length < 3) return { error: 'Enter a product title.' };
  if (!categoryId) return { error: 'Choose a category.' };
  if (!priceRaw || Number(priceRaw) <= 0) return { error: 'Enter a price greater than zero.' };
  const specs: Record<string, string> = {};
  keys.forEach((key, i) => {
    const value = values[i];
    if (key && value) specs[key] = value;
  });

  const category = await db.productCategory.findUnique({ where: { id: categoryId } });
  if (!category) return { error: 'Choose a valid category.' };
  if (sku) {
    const skuTaken = await db.product.findUnique({ where: { sku } });
    if (skuTaken && skuTaken.vendorProfileId !== vendor.id) {
      return { error: 'That SKU is already used by another product.' };
    }
  }

  const status = intent === 'review' ? PRODUCT_STATUS.PENDING_REVIEW : PRODUCT_STATUS.DRAFT;
  const data = {
    title,
    categoryId,
    description: description || null,
    price: priceRaw,
    compareAtPrice: compareRaw && Number(compareRaw) > Number(priceRaw) ? compareRaw : null,
    sku: sku || null,
    status,
    specs: Object.keys(specs).length > 0 ? (specs as never) : undefined,
  };

  let savedId = productId;
  try {
    if (productId) {
      const existing = await db.product.findUnique({ where: { id: productId } });
      if (!existing || existing.vendorProfileId !== vendor.id) return { error: 'Product not found.' };
      await db.product.update({ where: { id: productId }, data });
    } else {
      const slug = await uniqueProductSlug(title);
      const product = await db.product.create({
        data: {
          ...data,
          vendorProfileId: vendor.id,
          slug,
          images: {
            create: {
              url: svgDataUri(title, '#1D4ED8', '#0B1F3A', category.name),
              alt: title,
              sortOrder: 0,
            },
          },
          inventory: { create: { quantity: stock, lowStockThreshold: 5 } },
        },
      });
      savedId = product.id;
    }
  } catch (e) {
    if (isRedirectError(e)) throw e;
    return { error: 'Could not save the product. Please try again.' };
  }

  // Keep inventory quantity in sync on edit.
  if (productId) {
    const inventory = await db.inventory.findUnique({ where: { productId } });
    if (inventory && inventory.quantity !== stock) {
      const delta = stock - inventory.quantity;
      await db.$transaction([
        db.inventory.update({ where: { id: inventory.id }, data: { quantity: stock } }),
        db.inventoryMovement.create({ data: { inventoryId: inventory.id, delta, reason: 'Manual update' } }),
      ]);
    }
  }

  revalidatePath('/vendor/products');
  revalidatePath('/products');
  redirect('/vendor/products?saved=1');
}

export async function submitProductForReviewAction(formData: FormData): Promise<void> {
  const vendor = await requireApprovedVendor();
  const productId = str(formData, 'productId');
  const product = await db.product.findUnique({ where: { id: productId } });
  if (!product || product.vendorProfileId !== vendor.id) redirect('/vendor/products');
  await db.product.update({ where: { id: productId }, data: { status: PRODUCT_STATUS.PENDING_REVIEW } });
  revalidatePath('/vendor/products');
  redirect('/vendor/products?submitted=1');
}

export async function archiveProductAction(formData: FormData): Promise<void> {
  const vendor = await requireApprovedVendor();
  const productId = str(formData, 'productId');
  const product = await db.product.findUnique({ where: { id: productId } });
  if (!product || product.vendorProfileId !== vendor.id) redirect('/vendor/products');
  await db.product.update({ where: { id: productId }, data: { status: PRODUCT_STATUS.ARCHIVED } });
  revalidatePath('/vendor/products');
  redirect('/vendor/products?archived=1');
}

// ---------------------------------------------------------------------------
// ORDER STATUS TRANSITIONS
// ---------------------------------------------------------------------------

export async function transitionVendorOrderAction(formData: FormData): Promise<void> {
  const vendor = await requireApprovedVendor();
  const vendorOrderId = str(formData, 'vendorOrderId');
  const nextStatus = str(formData, 'nextStatus');
  const note = str(formData, 'note').slice(0, 500) || null;

  const vendorOrder = await db.vendorOrder.findUnique({
    where: { id: vendorOrderId },
    include: { order: true, vendorProfile: true, delivery: true, items: true },
  });
  if (!vendorOrder || vendorOrder.vendorProfileId !== vendor.id) redirect('/vendor/orders');

  const allowed = VENDOR_ORDER_TRANSITIONS[vendorOrder.status] ?? [];
  if (!allowed.includes(nextStatus)) {
    backWithError(`/vendor/orders/${vendorOrderId}`, 'That status change is not allowed.');
  }

  await db.$transaction(async (tx) => {
    await tx.vendorOrder.update({
      where: { id: vendorOrder.id },
      data: {
        status: nextStatus,
        fulfillmentStatus:
          nextStatus === VENDOR_ORDER_STATUS.DELIVERED
            ? 'FULFILLED'
            : nextStatus === VENDOR_ORDER_STATUS.CANCELLED
              ? 'UNFULFILLED'
              : vendorOrder.fulfillmentStatus,
      },
    });
    await tx.orderStatusHistory.create({
      data: {
        orderId: vendorOrder.orderId,
        status: nextStatus,
        note: note ?? `${vendorOrder.subOrderNumber} moved to ${nextStatus} by vendor`,
      },
    });
    if (vendorOrder.delivery) {
      const deliveryStatus =
        nextStatus === 'PROCESSING'
          ? 'ASSIGNED'
          : nextStatus === 'SHIPPED'
            ? 'IN_TRANSIT'
            : nextStatus === 'DELIVERED'
              ? 'DELIVERED'
              : nextStatus === 'CANCELLED'
                ? 'RETURNED'
                : 'AWAITING_ASSIGNMENT';
      await tx.delivery.update({ where: { id: vendorOrder.delivery.id }, data: { status: deliveryStatus } });
      await tx.deliveryTrackingEvent.create({
        data: { deliveryId: vendorOrder.delivery.id, status: deliveryStatus, note: note ?? undefined },
      });
    }
    await notify(tx, {
      userId: vendorOrder.order.userId,
      type: 'ORDER_STATUS',
      title: `Order ${vendorOrder.subOrderNumber} is now ${nextStatus.toLowerCase()}`,
      body: note ?? 'Track the status in your dashboard.',
      link: `/dashboard/orders/${vendorOrder.orderId}`,
    });
  });

  await syncParentOrderStatus(vendorOrder.orderId);
  revalidatePath(`/vendor/orders/${vendorOrderId}`);
  revalidatePath('/vendor/orders');
  redirect(`/vendor/orders/${vendorOrderId}`);
}

// ---------------------------------------------------------------------------
// REVIEW RESPONSES
// ---------------------------------------------------------------------------

export async function respondToReviewAction(_prev: VendorState, formData: FormData): Promise<VendorState> {
  const vendor = await requireApprovedVendor();
  const reviewId = str(formData, 'reviewId');
  const body = str(formData, 'body').slice(0, 1000);
  if (body.length < 2) return { error: 'Write a short response.' };

  // The review must target one of this vendor's products or the vendor's shop.
  const productIds = await db.product.findMany({ where: { vendorProfileId: vendor.id }, select: { id: true } });
  const pidSet = new Set(productIds.map((p) => p.id));
  const review = await db.review.findUnique({ where: { id: reviewId } });
  const ownsTarget =
    review &&
    ((review.targetType === 'PRODUCT' && pidSet.has(review.targetId)) ||
      (review.targetType === 'SHOP' && review.targetId === vendor.id));
  if (!ownsTarget) return { error: 'Review not found.' };

  await db.reviewResponse.create({ data: { reviewId, responderId: vendor.userId, body } });
  revalidatePath('/vendor/reviews');
  return { success: 'Response published.' };
}

// ---------------------------------------------------------------------------
// PAYOUTS
// ---------------------------------------------------------------------------

export async function requestPayoutAction(_prev: VendorState, formData: FormData): Promise<VendorState> {
  const vendor = await requireApprovedVendor();
  const amountRaw = parseAmountOrNull(formData.get('amount'));
  const method = str(formData, 'method') || 'MOBILE_MONEY';
  const destination = str(formData, 'destination');

  if (!amountRaw || Number(amountRaw) < 10000) return { error: 'Minimum withdrawal is TZS 10,000.' };
  if (destination.length < 6) return { error: 'Enter the mobile number or account number to pay to.' };

  const available = await vendorAvailableBalance(vendor.id);
  if (new Prisma.Decimal(amountRaw).gt(available)) {
    return { error: `Amount exceeds your available balance of TZS ${Number(available).toLocaleString('en-US')}.` };
  }

  await db.payout.create({
    data: {
      profileType: 'VENDOR',
      profileId: vendor.id,
      amount: toDecimalString(amountRaw),
      status: 'REQUESTED',
      method: method === 'BANK' ? 'BANK' : 'MOBILE_MONEY',
      destination: { destination },
      notes: `Requested by ${vendor.businessName}`,
    },
  });

  const financeAdmins = await db.user.findMany({
    where: { roles: { some: { role: { name: { in: ['SUPER_ADMIN', 'FINANCE_ADMIN'] } } } } },
    select: { id: true },
  });
  for (const admin of financeAdmins) {
    await notify(db, {
      userId: admin.id,
      type: 'PAYOUT_REQUEST',
      title: 'Vendor withdrawal request',
      body: `${vendor.businessName} requested TZS ${Number(amountRaw).toLocaleString('en-US')} via ${method === 'BANK' ? 'bank transfer' : 'mobile money'}.`,
      link: '/admin/withdrawals',
    });
  }
  await audit(db, {
    actorId: vendor.userId,
    action: 'PAYOUT_REQUESTED',
    entity: 'Payout',
    entityId: vendor.id,
    metadata: { amount: amountRaw, method },
  });

  revalidatePath('/vendor/withdrawals');
  return { success: 'Withdrawal request submitted. The finance team will review it.' };
}

/** Creates (or reuses) a conversation between the vendor and a customer. */
export async function messageCustomerAction(formData: FormData): Promise<void> {
  await requireApprovedVendor();
  const userId = str(formData, 'userId');
  const subject = str(formData, 'subject').slice(0, 120) || 'Customer message';
  if (!userId) redirect('/vendor/customers');

  const { startConversationAction } = await import('@/lib/actions/messages');
  const fd = new FormData();
  fd.set('userId', userId);
  fd.set('subject', subject);
  await startConversationAction(fd);
}
