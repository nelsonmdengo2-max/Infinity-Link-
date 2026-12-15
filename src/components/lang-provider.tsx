'use client';

import { createContext, useContext } from 'react';

type LangContextValue = { lang: string; t: (key: string) => string };

const LangContext = createContext<LangContextValue>({ lang: 'en', t: (key) => key });

export function LanguageProvider({
  lang,
  overlay,
  children,
}: {
  lang: string;
  overlay: Record<string, string>;
  children: React.ReactNode;
}) {
  const t = (key: string) => overlay[key] ?? key;
  return <LangContext.Provider value={{ lang, t }}>{children}</LangContext.Provider>;
}

export function useLang(): LangContextValue {
  return useContext(LangContext);
}
