import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import siteJson from '../content/site.json';
import uiJson from '../content/ui.json';
import type { Locale, Localized, SiteData, UiStrings } from '../types';

export const site = siteJson as unknown as SiteData;
export const ui = uiJson as unknown as Record<Locale, UiStrings>;

const STORAGE_KEY = 'prism:locale';

interface I18nValue {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  toggleLocale: () => void;
  /** Localize a localized object or pass a plain string through. */
  L: (value: Localized | string) => string;
  /** UI dictionary for the active locale. */
  t: UiStrings;
}

const I18nContext = createContext<I18nValue | null>(null);

function readInitialLocale(): Locale {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved === 'zh' || saved === 'en') return saved;
  } catch {
    /* storage can be unavailable in private mode */
  }
  return 'en';
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(readInitialLocale);

  const setLocale = useCallback((next: Locale) => {
    setLocaleState(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      /* ignore */
    }
  }, []);

  const toggleLocale = useCallback(() => {
    setLocale(locale === 'zh' ? 'en' : 'zh');
  }, [locale, setLocale]);

  useEffect(() => {
    document.documentElement.lang = locale === 'zh' ? 'zh-CN' : 'en';
    document.title = site.seo.title[locale];
    const setMeta = (selector: string, content: string) => {
      document.querySelector(selector)?.setAttribute('content', content);
    };
    setMeta('meta[name="description"]', site.seo.description[locale]);
    setMeta('meta[property="og:title"]', site.seo.title[locale]);
    setMeta('meta[property="og:description"]', site.seo.description[locale]);
    setMeta('meta[property="og:locale"]', locale === 'zh' ? 'zh_CN' : 'en_US');
    setMeta('meta[name="twitter:title"]', site.seo.title[locale]);
    setMeta('meta[name="twitter:description"]', site.seo.description[locale]);
  }, [locale]);

  const L = useCallback(
    (value: Localized | string) => (typeof value === 'string' ? value : value[locale]),
    [locale],
  );

  const value = useMemo<I18nValue>(
    () => ({ locale, setLocale, toggleLocale, L, t: ui[locale] }),
    [locale, setLocale, toggleLocale, L],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nValue {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error('useI18n must be used within <I18nProvider>');
  return ctx;
}
