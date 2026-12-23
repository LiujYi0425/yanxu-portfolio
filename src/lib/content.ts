import siteJson from '../content/site.json';
import worksJson from '../content/works.json';
import aboutJson from '../content/about.json';
import archiveJson from '../content/archive.json';
import collectionsJson from '../content/collections.json';
import collaborateJson from '../content/collaborate.json';
import uiJson from '../content/ui.json';
import type { AboutData, ArchiveData, CollectionId, CollectionsData, CollaborateData, Locale, Localized, SiteData, UiStrings, Work, WorksData } from '../types';

export const siteData = siteJson as unknown as SiteData;
export const worksData = worksJson as unknown as WorksData;
export const aboutData = aboutJson as unknown as AboutData;
export const archiveData = archiveJson as unknown as ArchiveData;
export const collectionsData = collectionsJson as unknown as CollectionsData;
export const collaborateData = collaborateJson as unknown as CollaborateData;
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

export function collectionBySlug(id: string) {
  return collectionsData.items.find((collection) => collection.id === id);
}

export function collectionForWork(work: Pick<Work, 'category'>) {
  return collectionBySlug(work.category);
}

export function collectionWorks(id: CollectionId) {
  return orderedWorks().filter((work) => work.category === id);
}

export function collectionArchiveItems(collection: { archiveIds: string[] }) {
  const ids = new Set(collection.archiveIds);
  return archiveItems().filter((item) => ids.has(item.id));
}

/** Newest archive additions first; original archive order remains stable on placeholder dates. */
export function recentArchiveItems(limit = 4) {
  return [...archiveItems()]
    .sort((a, b) => String(b.added).localeCompare(String(a.added)))
    .slice(0, limit);
}
