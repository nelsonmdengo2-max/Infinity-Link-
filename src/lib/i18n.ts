import { cookies } from 'next/headers';
import { en } from '@/dictionaries/en';
import { sw } from '@/dictionaries/sw';

export type Lang = 'en' | 'sw';
export type Translator = (key: string) => string;

const DICTS: Record<Lang, Record<string, string>> = { en, sw };

export async function getLang(): Promise<Lang> {
  const store = await cookies();
  return store.get('lang')?.value === 'sw' ? 'sw' : 'en';
}

export function translatorFor(lang: Lang): Translator {
  const dict = DICTS[lang] ?? en;
  return (key: string) => dict[key] ?? en[key] ?? key;
}

/** Server-side translator: reads the "lang" cookie and returns a translate function. */
export async function getT(): Promise<Translator> {
  return translatorFor(await getLang());
}
