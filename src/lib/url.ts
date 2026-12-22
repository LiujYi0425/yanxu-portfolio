import type { Locale } from '../types';

/** Base path configured by Astro (always ends with '/' because trailingSlash: 'always'). */
export const BASE_PATH = import.meta.env.BASE_URL || '/';

/** Prefix a root-relative public path with the deployment base (works for Vercel/Netlify root and GitHub Pages subpath). */
export function withBase(path: string): string {
  if (!path || /^(?:[a-z]+:)?\/\//i.test(path) || /^(?:mailto:|tel:|data:|blob:|#)/i.test(path)) return path;
  const clean = path.replace(/^\/+/, '');
  return `${BASE_PATH}${clean}`;
}

/** Logical path is the English canonical path (without base, without locale prefix), e.g. '/', '/work/', '/work/project-01/'. */
export function localizedPath(locale: Locale, logicalPath: string = '/'): string {
  const clean = logicalPath.startsWith('/') ? logicalPath : `/${logicalPath}`;
  if (locale === 'zh') {
    return withBase(clean === '/' ? '/zh/' : `/zh${clean}`);
  }
  return withBase(clean);
}

/** Absolute URL for canonical / og / sitemap (siteUrl is injected from Astro.site). */
export function absoluteUrl(site: URL | undefined, logicalPath: string, locale: Locale): string {
  const base = site?.toString() || 'https://example.com/';
  const root = new URL(base);
  const rel = localizedPath(locale, logicalPath);
  return new URL(rel, root.origin).toString();
}

export function stripLocale(pathname: string): string {
  const path = pathname.replace(BASE_PATH, '/').replace(/\/{2,}/g, '/');
  if (path === '/zh' || path === '/zh/') return '/';
  return path.startsWith('/zh/') ? path.slice(3) : path;
}

export function localeFromPath(pathname: string): Locale {
  const path = pathname.replace(BASE_PATH, '/');
  return path === '/zh' || path.startsWith('/zh/') ? 'zh' : 'en';
}
