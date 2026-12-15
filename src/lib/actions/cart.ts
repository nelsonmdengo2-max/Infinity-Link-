'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { db } from '@/lib/prisma';
import { getSession, requireUser } from '@/lib/auth';

function withParam(url: string, key: string, value: string): string {
  const sep = url.includes('?') ? '&' : '?';
  return `${url}${sep}${key}=${encodeURIComponent(value)}`;
}

export async function addToCartAction(formData: FormData): Promise<void> {
  const back = String(formData.get('back') ?? '/products');
  const productId = String(formData.get('productId') ?? '');
  const qtyRaw = Number(formData.get('quantity') ?? 1);
  const quantity = Number.isFinite(qtyRaw) && qtyRaw >= 1 ? Math.min(Math.floor(qtyRaw), 999) : 1;

  const session = await getSession();
  if (!session) redirect(`/login?next=${encodeURIComponent(back)}`);

  const product = await db.product.findUnique({ where: { id: productId }, include: { inventory: true } });
  if (!product || product.status !== 'PUBLISHED') {
    redirect(withParam(back, 'cartError', 'unavailable'));
  }
  if (product.inventory && product.inventory.quantity < quantity) {
    redirect(withParam(back, 'cartError', 'stock'));
  }

  const cart = await db.cart.upsert({
    where: { userId: session.user.id },
    update: {},
    create: { userId: session.user.id },
  });

  await db.cartItem.upsert({
    where: { cartId_productId: { cartId: cart.id, productId } },
    update: { quantity: { increment: quantity } },
    create: { cartId: cart.id, productId, quantity },
  });

  revalidatePath('/cart');
  revalidatePath('/products');
  redirect(withParam(back, 'added', '1'));
}

export async function updateCartItemAction(formData: FormData): Promise<void> {
  const session = await requireUser('/cart');
  const itemId = String(formData.get('itemId') ?? '');
  const qtyRaw = Number(formData.get('quantity') ?? 1);
  const quantity = Number.isFinite(qtyRaw) ? Math.max(0, Math.min(Math.floor(qtyRaw), 999)) : 1;

  const item = await db.cartItem.findUnique({ where: { id: itemId }, include: { cart: true, product: { include: { inventory: true } } } });
  if (!item || item.cart.userId !== session.user.id) redirect('/cart');

  if (quantity === 0) {
    await db.cartItem.delete({ where: { id: itemId } });
  } else if (item.product.inventory && item.product.inventory.quantity < quantity) {
    redirect('/cart?error=stock');
  } else {
    await db.cartItem.update({ where: { id: itemId }, data: { quantity } });
  }
  revalidatePath('/cart');
  redirect('/cart');
}

export async function removeCartItemAction(formData: FormData): Promise<void> {
  const session = await requireUser('/cart');
  const itemId = String(formData.get('itemId') ?? '');
  const item = await db.cartItem.findUnique({ where: { id: itemId }, include: { cart: true } });
  if (item && item.cart.userId === session.user.id) {
    await db.cartItem.delete({ where: { id: itemId } });
  }
  revalidatePath('/cart');
  redirect('/cart');
}

export async function clearCartAction(): Promise<void> {
  const session = await requireUser('/cart');
  const cart = await db.cart.findUnique({ where: { userId: session.user.id } });
  if (cart) {
    await db.cartItem.deleteMany({ where: { cartId: cart.id } });
  }
  revalidatePath('/cart');
  redirect('/cart');
}
