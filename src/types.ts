import uiJson from './content/ui.json';

export type Locale = 'zh' | 'en';

export interface Localized {
  zh: string;
  en: string;
}

export type ColorKey =
  | 'ink'
  | 'vermilion'
  | 'azurite'
  | 'gamboge'
  | 'jade'
  | 'mauve'
  | 'indigo';

/* ---------- site.json ---------- */

export interface NavItem {
  id: string;
  num: string;
  color: ColorKey;
  zh: string;
  en: string;
}

export interface Stat {
  value: string;
  unit: Localized;
  label: Localized;
}

export interface PracticeItem {
  key: string;
  glyph: string;
  color: ColorKey;
  name: Localized;
  title: Localized;
  desc: Localized;
  level: number;
  tools: string[];
}

export interface SiteData {
  brand: {
    name: Localized;
    roman: string;
    role: Localized;
    issue: Localized;
    location: Localized;
    timezone: string;
    coordinates: string;
  };
  seo: {
    title: Localized;
    description: Localized;
  };
  nav: NavItem[];
  hero: {
    kicker: Localized;
    title: Array<{ zh: string; en: string; accent: boolean }>;
    lead: Localized;
    availability: Localized;
    moonCaption: Localized;
    chips: Array<{ zh: string; en: string; hex: string }>;
    stats: Stat[];
  };
  marquee: Localized[];
  preface: {
    headline: Localized;
    lead: Localized;
    body: Localized[];
    plate: {
      src: string;
      alt: Localized;
      caption: Localized;
      quote: Localized;
    };
    practice: {
      title: Localized;
      intro: Localized;
      items: PracticeItem[];
      expandingLabel: Localized;
      expanding: Localized[];
    };
  };
  contact: {
    kicker: Localized;
    title: Localized;
    body: Localized;
    email: string;
    responseTime: Localized;
    topics: Array<{ id: string; zh: string; en: string }>;
    socials: Array<{ label: Localized | string; url: string; placeholder?: boolean }>;
  };
  footer: {
    statement: Localized;
    paletteNote: Localized;
    palette: Array<{ zh: string; en: string; hex: string }>;
    colophon: Localized;
    fonts: string;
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
  color: ColorKey;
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
  categories: Array<{ id: string; zh: string; en: string; color: ColorKey }>;
  items: Work[];
}

/* ---------- achievements.json ---------- */

export type HonorType = 'award' | 'milestone' | 'published';

export interface HonorItem {
  id: string;
  year: string;
  type: HonorType;
  color: ColorKey;
  title: Localized;
  org: Localized;
  project: Localized;
  note: Localized;
}

export interface AchievementsData {
  featured: {
    year: string;
    color: ColorKey;
    seal: string;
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
  color: ColorKey;
  role: Localized;
  org: Localized;
  location: Localized;
  desc: Localized;
  points: Localized[];
  tags: string[];
}

export interface ResumeEducation {
  period: string;
  color: ColorKey;
  title: Localized;
  org: Localized;
  note: Localized;
}

export interface ResumeData {
  summary: Localized;
  experiences: ResumeExperience[];
  education: ResumeEducation[];
  toolkit: Array<{ group: Localized; color: ColorKey; items: string[] }>;
}

/* ---------- assets.json ---------- */

export type AssetKind = 'image' | 'video' | 'ip';

export interface ArchiveAsset {
  id: string;
  kind: AssetKind;
  title: Localized;
  alt?: Localized;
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
  glyph: string;
  color: ColorKey;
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
