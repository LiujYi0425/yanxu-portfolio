/**
 * Resolve a public asset path against Vite's BASE_URL so the same build
 * works at a domain root (Vercel/Netlify) and under a GitHub Pages subpath.
 */
export function assetUrl(path: string): string {
  if (!path) return '';
  if (/^(https?:|data:|blob:|mailto:|#)/.test(path)) return path;
  const base = import.meta.env.BASE_URL || '/';
  return `${base.replace(/\/+$/, '')}/${path.replace(/^\/+/, '')}`;
}
