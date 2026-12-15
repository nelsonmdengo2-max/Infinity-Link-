'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { db } from '@/lib/prisma';
import { requireUser } from '@/lib/auth';
import { isRedirectError } from '@/lib/utils';

export type AccountState = { error?: string; success?: string };

function str(formData: FormData, key: string): string {
  return String(formData.get(key) ?? '').trim();
}

export async function updateProfileAction(_prev: AccountState, formData: FormData): Promise<AccountState> {
  const session = await requireUser();
  const name = str(formData, 'name');
  const phone = str(formData, 'phone');
  if (name.length < 2) return { error: 'Enter your full name.' };
  if (phone && !/^[+0-9 ()-]{7,20}$/.test(phone)) return { error: 'Enter a valid phone number.' };

  try {
    await db.user.update({
      where: { id: session.user.id },
      data: { name, phone: phone || null },
    });
  } catch (e) {
    if (isRedirectError(e)) throw e;
    return { error: 'Could not save your profile. Please try again.' };
  }
  revalidatePath('/dashboard/settings');
  revalidatePath('/vendor/settings');
  revalidatePath('/pro-dashboard/settings');
  return { success: 'Profile updated.' };
}

export async function changePasswordAction(_prev: AccountState, formData: FormData): Promise<AccountState> {
  const session = await requireUser();
  const { default: bcrypt } = await import('bcryptjs');
  const current = str(formData, 'currentPassword');
  const next = str(formData, 'newPassword');
  const confirm = str(formData, 'confirmPassword');

  if (next.length < 8) return { error: 'New password must be at least 8 characters.' };
  if (next !== confirm) return { error: 'New password and confirmation do not match.' };

  const user = await db.user.findUnique({ where: { id: session.user.id } });
  if (!user) return { error: 'Account not found.' };
  const ok = await bcrypt.compare(current, user.passwordHash);
  if (!ok) return { error: 'Your current password is incorrect.' };

  const passwordHash = await bcrypt.hash(next, 10);
  await db.user.update({ where: { id: user.id }, data: { passwordHash } });
  return { success: 'Password changed.' };
}

export async function saveAddressAction(_prev: AccountState, formData: FormData): Promise<AccountState> {
  const session = await requireUser('/dashboard/addresses');
  const label = str(formData, 'label');
  const region = str(formData, 'region');
  const city = str(formData, 'city');
  const street = str(formData, 'street');
  const building = str(formData, 'building');
  const makeDefault = formData.get('isDefault') === 'on';

  if (label.length < 2) return { error: 'Give the address a label (e.g. Home, Office).' };
  if (region.length < 2) return { error: 'Choose a region.' };
  if (city.length < 2) return { error: 'Enter your city.' };
  if (street.length < 4) return { error: 'Enter the street or area.' };

  try {
    if (makeDefault) {
      await db.address.updateMany({ where: { userId: session.user.id }, data: { isDefault: false } });
    }
    await db.address.create({
      data: {
        userId: session.user.id,
        label,
        region,
        city,
        street,
        building: building || null,
        isDefault: makeDefault,
      },
    });
  } catch (e) {
    if (isRedirectError(e)) throw e;
    return { error: 'Could not save the address. Please try again.' };
  }
  revalidatePath('/dashboard/addresses');
  return { success: 'Address saved.' };
}

export async function setDefaultAddressAction(formData: FormData): Promise<void> {
  const session = await requireUser('/dashboard/addresses');
  const id = str(formData, 'addressId');
  const address = await db.address.findUnique({ where: { id } });
  if (address && address.userId === session.user.id) {
    await db.$transaction([
      db.address.updateMany({ where: { userId: session.user.id }, data: { isDefault: false } }),
      db.address.update({ where: { id }, data: { isDefault: true } }),
    ]);
  }
  revalidatePath('/dashboard/addresses');
  redirect('/dashboard/addresses');
}

export async function deleteAddressAction(formData: FormData): Promise<void> {
  const session = await requireUser('/dashboard/addresses');
  const id = str(formData, 'addressId');
  const address = await db.address.findUnique({ where: { id } });
  if (address && address.userId === session.user.id) {
    await db.address.delete({ where: { id } });
  }
  revalidatePath('/dashboard/addresses');
  redirect('/dashboard/addresses');
}

export async function markAllNotificationsReadAction(): Promise<void> {
  const session = await requireUser();
  await db.notification.updateMany({
    where: { userId: session.user.id, readAt: null },
    data: { readAt: new Date() },
  });
  revalidatePath('/dashboard/notifications');
  redirect('/dashboard/notifications');
}

export async function markNotificationReadAction(formData: FormData): Promise<void> {
  const session = await requireUser();
  const id = str(formData, 'notificationId');
  const notification = await db.notification.findUnique({ where: { id } });
  if (notification && notification.userId === session.user.id && !notification.readAt) {
    await db.notification.update({ where: { id }, data: { readAt: new Date() } });
  }
  revalidatePath('/dashboard/notifications');
}
