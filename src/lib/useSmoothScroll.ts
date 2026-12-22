import { useEffect } from 'react';
import Lenis from 'lenis';

/**
 * Light damping for wheel scrolling (Lenis, MIT). Disabled for touch devices
 * and prefers-reduced-motion; dialogs pause it through `useScrollLock`.
 */
export function useSmoothScroll(): void {
  useEffect(() => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const coarse = window.matchMedia('(pointer: coarse)').matches;
    if (reduce || coarse) return;
    let lenis: Lenis | null = null;
    try {
      lenis = new Lenis({ duration: 0.95, smoothWheel: true, wheelMultiplier: 0.9, touchMultiplier: 1.4 });
    } catch {
      return;
    }
    window.__prismLenis = lenis as unknown as Window['__prismLenis'];
    let raf = 0;
    const loop = (time: number) => {
      lenis?.raf(time);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      window.__prismLenis = undefined;
      lenis?.destroy();
    };
  }, []);
}
