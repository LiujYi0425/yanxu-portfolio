import uiJson from './content/ui.json';

export type Locale = 'zh' | 'en';
export type Mood = 'oat' | 'porcelain' | 'clay';
export type AccentKey = 'a1' | 'a2' | 'a3' | 'a4' | 'a5' | 'a6' | 'a7';
export type WorkEffect = 'bloom' | 'focus' | 'ripple' | 'spring' | 'slide' | 'flow';

export interface Localized {
  zh: string;
  en: string;
}

/* ---------- site.json ---------- */

export interface NavItem {
  id: string;
  zh: string;
  en: string;
}

export interface Skill {
  id: string;
  index: string;
  accent: AccentKey;
  title: Localized;
  kicker: Localized;
  desc: Localized;
  tags: string[];
}

export interface SiteData {
  brand: {
    mark: string;
    name: Localized;
    role: Localized;
    status: Localized;
    location: Localized;
    timezone: string;
  };
  seo: {
    title: Localized;
    description: Localized;
  };
  nav: NavItem[];
  hero: {
    kicker: Localized;
    titleName: Localized;
    titleTagline: Localized;
    lead: Localized;
    primaryCta: Localized;
    overviewCta: Localized;
    deckHint: Localized;
    statusChip: Localized;
    floatingTags: Localized[];
  };
  ticker: Localized[];
  about: {
    eyebrow: Localized;
    title: Localized;
    lead: Localized;
    paragraphs: Localized[];
    avatar: string;
    avatarAlt: Localized;
    quote: Localized;
    facts: Array<{ value: string; label: Localized }>;
    expandingLabel: Localized;
    expanding: Localized[];
    skills: Skill[];
  };
  contact: {
    eyebrow: Localized;
    title: Localized;
    lead: Localized;
    email: string;
    responseTime: Localized;
    topics: Array<{ id: string; zh: string; en: string }>;
    socials: Array<{ label: Localized | string; url: string; placeholder?: boolean }>;
  };
  footer: {
    statement: Localized;
    colophon: Localized;
  };
}

/* ---------- works.json ---------- */

export interface WorkLink {
  label: Localized;
  url: string;
  placeholder?: boolean;
  kind?: 'primary' | 'ghost';
}

export interface WorkMetric {
  value: string;
  label: Localized;
}

export interface Work {
  id: string;
  index: string;
  accent: AccentKey;
  effect: WorkEffect;
  category: string;
  year: string;
  span: 'wide' | 'narrow';
  title: Localized;
  subtitle: Localized;
  summary: Localized;
  cover: string;
  coverAlt: Localized;
  role: Localized;
  timeline: Localized;
  tags: string[];
  challenge: Localized;
  approach: Localized;
  outcome: Localized;
  metrics: WorkMetric[];
  links: WorkLink[];
}

export interface WorksData {
  intro: Localized;
  categories: Array<{ id: string; zh: string; en: string }>;
  items: Work[];
}

/* ---------- achievements.json ---------- */

export type HonorType = 'award' | 'milestone' | 'published';

export interface HonorItem {
  id: string;
  year: string;
  type: HonorType;
  accent: AccentKey;
  title: Localized;
  org: Localized;
  project: Localized;
  note: Localized;
}

export interface AchievementsData {
  intro: Localized;
  featured: {
    year: string;
    accent: AccentKey;
    badge: Localized;
    title: Localized;
    org: Localized;
    desc: Localized;
    tags: string[];
  };
  items: HonorItem[];
}

/* ---------- resume.json ---------- */

export interface ResumeExperience {
  period: string;
  accent: AccentKey;
  role: Localized;
  org: Localized;
  location: Localized;
  desc: Localized;
  points: Localized[];
  tags: string[];
}

export interface ResumeEducation {
  period: string;
  accent: AccentKey;
  title: Localized;
  org: Localized;
  note: Localized;
}

export interface ResumeData {
  intro: Localized;
  summary: Localized;
  experiences: ResumeExperience[];
  education: ResumeEducation[];
  toolkit: Array<{ group: Localized; accent: AccentKey; items: string[] }>;
}

/* ---------- assets.json ---------- */

export type AssetKind = 'image' | 'video' | 'ip';

export interface ArchiveAsset {
  id: string;
  kind: AssetKind;
  title: Localized;
  alt: Localized;
  src: string;
  poster?: string;
  year: string;
  medium: Localized;
  size: string;
  duration?: string;
  palette?: string[];
  note: Localized;
  tags: string[];
}

export interface AssetCategory {
  id: string;
  index: string;
  accent: AccentKey;
  title: Localized;
  subtitle: Localized;
  ratio: string;
  items: ArchiveAsset[];
}

export interface AssetsData {
  intro: Localized;
  categories: AssetCategory[];
}

/* ---------- ui.json ---------- */

export type UiStrings = typeof uiJson.zh;
