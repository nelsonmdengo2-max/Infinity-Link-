'use server';

import { cookies } from 'next/headers';
import { revalidatePath } from 'next/cache';

const ALLOWED = ['en', 'sw'] as const;

export async function setLanguage(formData: FormData): Promise<void> {
  const value = String(formData.get('lang') ?? 'en');
  const lang = ALLOWED.find((l) => l === value) ?? 'en';
  const store = await cookies();
  store.set('lang', lang, { path: '/', maxAge: 60 * 60 * 24 * 365, sameSite: 'lax' });
  revalidatePath('/', 'layout');
}
