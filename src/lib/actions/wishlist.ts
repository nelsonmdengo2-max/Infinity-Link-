'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { db } from '@/lib/prisma';
import { getSession } from '@/lib/auth';

function withParam(url: string, key: string, value: string): string {
  const sep = url.includes('?') ? '&' : '?';
  return `${url}${sep}${key}=${encodeURIComponent(value)}`;
}

export async function toggleWishlistAction(formData: FormData): Promise<void> {
  const back = String(formData.get('back') ?? '/products');
  const productId = String(formData.get('productId') ?? '');

  const session = await getSession();
  if (!session) redirect(`/login?next=${encodeURIComponent(back)}`);

  const existing = await db.wishlistItem.findUnique({
    where: { userId_productId: { userId: session.user.id, productId } },
  });

  if (existing) {
    await db.wishlistItem.delete({ where: { id: existing.id } });
  } else {
    const product = await db.product.findUnique({ where: { id: productId } });
    if (!product) redirect(back);
    await db.wishlistItem.create({ data: { userId: session.user.id, productId } });
  }

  revalidatePath('/wishlist');
  revalidatePath('/dashboard/wishlist');
  revalidatePath(back);
  redirect(withParam(back, existing ? 'wremoved' : 'wadded', '1'));
}
