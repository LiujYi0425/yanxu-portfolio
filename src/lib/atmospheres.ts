import type { Atmosphere } from '../types';

export const ATMOSPHERES: Atmosphere[] = ['aurora', 'solstice', 'abyss'];
export const ATMOSPHERE_KEY = 'prism:atmosphere';
export const COOKIE_KEY = 'prism:cookie-choice';

export function readAtmosphere(): Atmosphere {
  try {
    const saved = window.localStorage.getItem(ATMOSPHERE_KEY);
    if (saved === 'aurora' || saved === 'solstice' || saved === 'abyss') return saved;
  } catch {
    /* ignore */
  }
  return 'aurora';
}
