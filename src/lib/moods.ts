import type { Mood } from '../types';

export const MOODS: Mood[] = ['oat', 'porcelain', 'clay'];
export const MOOD_KEY = 'prism:mood';
export const LEGACY_MOOD_KEY = 'prism:atmosphere';
export const COOKIE_KEY = 'prism:cookie-choice';

export const MOOD_COLORS: Record<Mood, string> = {
  oat: '#F3EEE5',
  porcelain: '#F5F6F2',
  clay: '#F4EDE3',
};

export function isMood(value: unknown): value is Mood {
  return value === 'oat' || value === 'porcelain' || value === 'clay';
}

export function readMood(): Mood {
  try {
    const saved = window.localStorage.getItem(MOOD_KEY);
    if (isMood(saved)) return saved;
    const legacy = window.localStorage.getItem(LEGACY_MOOD_KEY);
    if (legacy === 'solstice') return 'clay';
    if (legacy === 'abyss') return 'porcelain';
    if (legacy === 'aurora') return 'oat';
  } catch {
    /* storage may be unavailable */
  }
  return 'oat';
}
