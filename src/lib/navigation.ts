type LenisLike = { scrollTo: (target: HTMLElement | number, options?: { offset?: number; duration?: number }) => void };

declare global {
  interface Window {
    __prismLenis?: LenisLike & { start?: () => void; stop?: () => void };
  }
}

/** Smooth-scroll to a section, preferring Lenis (when active) and honouring reduced-motion. */
export function goToSection(id: string): void {
  const target = document.getElementById(id);
  if (!target) return;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const lenis = window.__prismLenis;
  if (lenis && !reduce) lenis.scrollTo(target, { offset: -84, duration: 1.05 });
  else target.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
  history.replaceState(null, '', `#${id}`);
}

export function goToTop(): void {
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const lenis = window.__prismLenis;
  if (lenis && !reduce) lenis.scrollTo(0, { duration: 1 });
  else window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
  history.replaceState(null, '', '#home');
}
