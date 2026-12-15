'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { db } from '@/lib/prisma';
import { getSession } from '@/lib/auth';
import { REVIEW_TARGETS } from '@/lib/constants';
import { isRedirectError } from '@/lib/utils';

export type ReviewState = { error?: string; success?: string };

export async function createReviewAction(_prev: ReviewState, formData: FormData): Promise<ReviewState> {
  const back = String(formData.get('back') ?? '/products');
  const targetType = String(formData.get('targetType') ?? 'PRODUCT');
  const targetId = String(formData.get('targetId') ?? '');
  const rating = Number(formData.get('rating') ?? 0);
  const comment = String(formData.get('comment') ?? '').trim().slice(0, 1000);

  const session = await getSession();
  if (!session) redirect(`/login?next=${encodeURIComponent(back)}`);

  if (!REVIEW_TARGETS.includes(targetType as (typeof REVIEW_TARGETS)[number])) return { error: 'Invalid review target.' };
  if (!targetId) return { error: 'Missing review target.' };
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) return { error: 'Rating must be between 1 and 5.' };
  if (!comment) return { error: 'Please write a short comment.' };

  let verifiedPurchase = false;
  if (targetType === 'PRODUCT') {
    const product = await db.product.findUnique({ where: { id: targetId } });
    if (!product) return { error: 'Product not found.' };
    const purchase = await db.orderItem.findFirst({
      where: {
        productId: targetId,
        vendorOrder: { order: { userId: session.user.id, status: { in: ['PAID', 'PROCESSING', 'PARTIALLY_FULFILLED', 'COMPLETED'] } } },
      },
    });
    verifiedPurchase = Boolean(purchase);
  } else if (targetType === 'PROFESSIONAL') {
    const profile = await db.professionalProfile.findUnique({ where: { id: targetId } });
    if (!profile) return { error: 'Professional not found.' };
  }

  try {
    await db.review.create({
      data: { authorId: session.user.id, targetType, targetId, rating, comment, verifiedPurchase },
    });
    // Keep denormalized professional rating in sync.
    if (targetType === 'PROFESSIONAL') {
      const agg = await db.review.aggregate({ _avg: { rating: true }, where: { targetType: 'PROFESSIONAL', targetId } });
      if (agg._avg.rating !== null) {
        await db.professionalProfile.update({ where: { id: targetId }, data: { rating: agg._avg.rating } });
      }
    }
  } catch (e) {
    if (isRedirectError(e)) throw e;
    return { error: 'Could not save your review. Please try again.' };
  }

  revalidatePath(back);
  return { success: 'Thank you, your review was published.' };
}
