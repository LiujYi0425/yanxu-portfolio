import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import type { Atmosphere } from '../types';
import { usePrefersReducedMotion } from '../lib/hooks';

// Code-split the WebGL shader bundle; the CSS fallback glows paint immediately.
const MeshGradient = lazy(() =>
  import('@paper-design/shaders-react').then((module) => ({ default: module.MeshGradient })),
);

/**
 * Fixed fluid light-field background.
 * Shader: Paper Shaders MeshGradient (Apache-2.0, github.com/paper-design/shaders).
 * Layers: WebGL gradient → CSS fallback glows → dark veil → fine grid → pointer light → grain.
 */
const PALETTES: Record<Atmosphere, { colors: string[]; speed: number; distortion: number; swirl: number }> = {
  aurora: {
    colors: ['#3a24c9', '#0b56a8', '#7b3cf0', '#12a8d8', '#d63c9d', '#1a1f6e'],
    speed: 0.22,
    distortion: 0.95,
    swirl: 0.55,
  },
  solstice: {
    colors: ['#5c1b2e', '#a53c1e', '#e07a2e', '#12727a', '#c23e6c', '#27102a'],
    speed: 0.2,
    distortion: 0.9,
    swirl: 0.48,
  },
  abyss: {
    colors: ['#062a45', '#0b5f8a', '#12b3a4', '#2c5cd6', '#6a3bd0', '#051a3a'],
    speed: 0.22,
    distortion: 1,
    swirl: 0.6,
  },
};

function detectWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    return Boolean(canvas.getContext('webgl2') || canvas.getContext('webgl'));
  } catch {
    return false;
  }
}

export function Background({ atmosphere }: { atmosphere: Atmosphere }) {
  const rootRef = useRef<HTMLDivElement>(null);
  const reduced = usePrefersReducedMotion();
  const [webgl] = useState(() => detectWebGL());
  const palette = useMemo(() => PALETTES[atmosphere], [atmosphere]);

  useEffect(() => {
    const root = rootRef.current;
    if (!root || reduced) return;
    let raf = 0;
    let tx = 0.5;
    let ty = 0.42;
    let cx = tx;
    let cy = ty;
    const tick = () => {
      raf = 0;
      cx += (tx - cx) * 0.1;
      cy += (ty - cy) * 0.1;
      root.style.setProperty('--px', `${(cx * 100).toFixed(2)}%`);
      root.style.setProperty('--py', `${(cy * 100).toFixed(2)}%`);
      if (Math.abs(tx - cx) + Math.abs(ty - cy) > 0.002) raf = requestAnimationFrame(tick);
    };
    const onMove = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse') return;
      tx = event.clientX / window.innerWidth;
      ty = event.clientY / window.innerHeight;
      if (!raf) raf = requestAnimationFrame(tick);
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    tick();
    return () => {
      window.removeEventListener('pointermove', onMove);
      cancelAnimationFrame(raf);
    };
  }, [reduced]);

  return (
    <div className={`atmosphere atmosphere--${atmosphere}`} ref={rootRef} data-webgl={webgl} aria-hidden="true">
      <div className="atmosphere__shader">
        {webgl ? (
          <Suspense fallback={null}>
            <MeshGradient
              colors={palette.colors}
              speed={reduced ? 0 : palette.speed}
              distortion={palette.distortion}
              swirl={palette.swirl}
              grainMixer={0.1}
              grainOverlay={0.05}
              style={{ width: '100%', height: '100%' }}
            />
          </Suspense>
        ) : null}
      </div>
      <div className="atmosphere__fallback" />
      <div className="atmosphere__veil" />
      <div className="atmosphere__grid" />
      <div className="atmosphere__cursor" />
      <div className="atmosphere__noise" />
    </div>
  );
}
