import siteJson from '../content/site.json';
import worksJson from '../content/works.json';
import aboutJson from '../content/about.json';
import archiveJson from '../content/archive.json';
import uiJson from '../content/ui.json';
import type { AboutData, ArchiveData, Locale, Localized, SiteData, UiStrings, WorksData } from '../types';

export const siteData = siteJson as unknown as SiteData;
export const worksData = worksJson as unknown as WorksData;
export const aboutData = aboutJson as unknown as AboutData;
export const archiveData = archiveJson as unknown as ArchiveData;
export const uiData = uiJson as unknown as Record<Locale, UiStrings>;

export const SITE = siteData;

export function getUi(locale: Locale): UiStrings {
  return uiData[locale];
}

export function pick(value: Localized | undefined, locale: Locale): string {
  if (!value) return '';
  return value[locale] ?? value.en ?? '';
}

/** Locale-aware helper returning a bound translator. */
export function translator(locale: Locale) {
  const t = uiData[locale];
  return {
    t,
    L: (value: Localized | string) => (typeof value === 'string' ? value : (value[locale] ?? value.en)),
  };
}

export function workBySlug(slug: string) {
  return worksData.items.find((work) => work.slug === slug);
}

export function orderedWorks() {
  return [...worksData.items].sort((a, b) => a.order - b.order);
}

export function flagshipWorks() {
  return orderedWorks().filter((work) => work.tier === 'flagship');
}

export function archiveItems() {
  return archiveData.categories.flatMap((category) =>
    category.items.map((item) => ({ ...item, categoryId: category.id, categoryTitle: category.title })),
  );
}

export function contactTopics(locale: Locale) {
  return siteData.contact.topics.map((topic) => ({ id: topic.id, label: locale === 'zh' ? topic.zh : topic.en }));
}
