export type Locale = 'en' | 'zh';
export type Mood = 'oat' | 'porcelain' | 'clay';
export type CategoryId = 'product' | 'web' | 'brand' | 'motion';
export type CollectionId = CategoryId;
export type Tier = 'flagship' | 'compact';
export type HonorType = 'award' | 'milestone' | 'published';
export type AssetKind = 'image' | 'video' | 'ip';

export interface Localized {
  en: string;
  zh: string;
}

/* ---------- site.json ---------- */
export interface SiteData {
  brand: { mark: string; legalName: Localized };
  seo: { title: Localized; description: Localized; siteUrl: string };
  profile: {
    name: Localized;
    role: Localized;
    positioning: Localized;
    availability: Localized;
    location: Localized;
    timezone: string;
    status: Localized;
    avatar: string;
    avatarAlt: Localized;
  };
  hero: { kicker: Localized; lead: Localized; primaryCta: Localized; secondaryCta: Localized };
  proof: Array<{ value: string; label: Localized }>;
  capabilitiesTeaser: Array<{ index: string; title: Localized; desc: Localized; href: string }>;
  nav: Array<{ id: string; href: string; zh: string; en: string }>;
  contact: {
    eyebrow: Localized;
    title: Localized;
    lead: Localized;
    email: string;
    responseTime: Localized;
    cvUrl: string;
    topics: Array<{ id: string; zh: string; en: string }>;
    socials: Array<{ label: Localized; url: string; placeholder?: boolean }>;
  };
  footer: { statement: Localized; colophon: Localized };
}

/* ---------- works.json ---------- */
export interface Metric {
  value: string;
  label: Localized;
  note?: Localized;
}

export interface WorkLink {
  label: Localized;
  url: string;
  kind: 'live' | 'source' | 'press';
  placeholder?: boolean;
}

export interface Decision {
  title: Localized;
  tension: Localized;
  decision: Localized;
  why: Localized;
  evidence: Localized;
}

export interface Work {
  id: string;
  slug: string;
  tier: Tier;
  featured: boolean;
  order: number;
  category: CategoryId;
  year: string;
  title: Localized;
  headline: Localized;
  summary: Localized;
  role: Localized;
  team?: Localized;
  timeline: Localized;
  stack: string[];
  metrics: Metric[];
  cover: { src: string; alt: Localized; width: number; height: number };
  links: WorkLink[];
  sections: {
    problem: Localized;
    constraints: Localized;
    decisions: Decision[];
    outcome: Localized;
    outcomeNote: Localized;
    reflection: Localized;
  };
  gallery: Array<{ src: string; alt: Localized; caption?: Localized }>;
  seo: { title: Localized; description: Localized; ogImage: string };
}

export interface WorksData {
  intro: Localized;
  categories: Array<{ id: 'all' | CategoryId; zh: string; en: string }>;
  items: Work[];
}

/* ---------- about.json ---------- */
export interface AboutData {
  eyebrow: Localized;
  title: Localized;
  lead: Localized;
  story: Localized[];
  peopleLine: Localized;
  principles: Array<{ title: Localized; desc: Localized; evidence: { label: Localized; href: string } }>;
  capabilities: Array<{
    id: string;
    title: Localized;
    summary: Localized;
    items: Array<{ name: Localized; level: Localized; evidence: Localized }>;
  }>;
  experience: Array<{
    period: string;
    role: Localized;
    org: Localized;
    location: Localized;
    desc: Localized;
    points: Localized[];
    tags: string[];
  }>;
  education: Array<{ period: string; title: Localized; org: Localized; note: Localized }>;
  recognition: Array<{
    id: string;
    year: string;
    type: HonorType;
    title: Localized;
    org: Localized;
    project: Localized;
    note: Localized;
  }>;
  now: { title: Localized; items: Localized[] };
  offClock: Localized;
  cvNote: Localized;
}

/* ---------- collections.json ---------- */
export interface CollectionItem {
  id: CollectionId;
  index: string;
  title: Localized;
  summary: Localized;
  lead: Localized;
  archiveIds: string[];
}

export interface CollectionsData {
  intro: Localized;
  items: CollectionItem[];
}

/* ---------- collaborate.json ---------- */
export interface CollaborateData {
  eyebrow: Localized;
  title: Localized;
  lead: Localized;
  status: Localized;
  engagements: Array<{
    id: string;
    index: string;
    title: Localized;
    summary: Localized;
    output: Localized;
  }>;
  prepareTitle: Localized;
  prepareLead: Localized;
  checklist: Localized[];
  process: Array<{ index: string; title: Localized; desc: Localized }>;
  faqs: Array<{ id: string; question: Localized; answer: Localized }>;
  ctaTitle: Localized;
  ctaLead: Localized;
  ctaNote: Localized;
}

/* ---------- archive.json ---------- */
export interface ArchiveAsset {
  id: string;
  kind: AssetKind;
  title: Localized;
  src: string;
  poster?: string;
  width: number;
  height: number;
  alt: Localized;
  year: string;
  medium: Localized;
  size: string;
  duration?: string;
  palette?: string[];
  note: Localized;
  tags: string[];
  collection: CollectionId;
  added: string;
  tools: Localized;
  provenance: Localized;
  license: Localized;
}

export interface ArchiveCategory {
  id: 'images' | 'motion' | 'ip';
  index: string;
  title: Localized;
  subtitle: Localized;
  ratio: string;
  items: ArchiveAsset[];
}

export interface ArchiveData {
  intro: Localized;
  categories: ArchiveCategory[];
}

/* ---------- ui.json ---------- */
import uiJson from './content/ui.json';
export type UiStrings = typeof uiJson.en;
