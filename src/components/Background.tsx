import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import type { Mood } from '../types';
import { usePrefersReducedMotion } from '../lib/hooks';

// Paper Shaders (Apache-2.0) — code-split so first paint is pure CSS pastel.
const GrainGradient = lazy(() =>
  import('@paper-design/shaders-react').then((module) => ({ default: module.GrainGradient })),
);

const PALETTES: Record<
  Mood,
  { colorBack: string; colors: string[]; softness: number; intensity: number; noise: number; shape: 'blob' | 'ripple' | 'wave'; speed: number }
> = {
  oat: {
    colorBack: '#F3EEE5',
    colors: ['#F7E3D2', '#E2ECD7', '#F3E5C2', '#DBE8EE', '#EBDDEA', '#F3DCE0'],
    softness: 0.72,
    intensity: 0.55,
    noise: 0.3,
    shape: 'blob',
    speed: 0.16,
  },
  porcelain: {
    colorBack: '#F5F6F2',
    colors: ['#DBEBF1', '#D7EFE4', '#F2ECD0', '#E1E1F2', '#F4E0E5', '#D5E6F2'],
    softness: 0.74,
    intensity: 0.5,
    noise: 0.27,
    shape: 'ripple',
    speed: 0.15,
  },
  clay: {
    colorBack: '#F4EDE3',
    colors: ['#F1E0D1', '#E8E3D2', '#F2D9C8', '#DEE4E3', '#EFDDD5', '#E9DFC9'],
    softness: 0.72,
    intensity: 0.52,
    noise: 0.32,
    shape: 'wave',
    speed: 0.14,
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

export function Background({ mood }: { mood: Mood }) {
  const rootRef = useRef<HTMLDivElement>(null);
  const reduced = usePrefersReducedMotion();
  const [webgl] = useState(() => detectWebGL());
  const palette = useMemo(() => PALETTES[mood], [mood]);

  useEffect(() => {
    const root = rootRef.current;
    if (!root || reduced) return;
    let raf = 0;
    let tx = 0.5;
    let ty = 0.4;
    let cx = tx;
    let cy = ty;
    const tick = () => {
      raf = 0;
      cx += (tx - cx) * 0.08;
      cy += (ty - cy) * 0.08;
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
    <div className={`sky sky--${mood}`} ref={rootRef} data-webgl={webgl} aria-hidden="true">
      <div className="sky__shader">
        {webgl ? (
          <Suspense fallback={null}>
            <GrainGradient
              colorBack={palette.colorBack}
              colors={palette.colors}
              softness={palette.softness}
              intensity={palette.intensity}
              noise={palette.noise}
              shape={palette.shape}
              speed={reduced ? 0 : palette.speed}
              style={{ width: '100%', height: '100%' }}
            />
          </Suspense>
        ) : null}
      </div>
      <div className="sky__fallback" />
      <div className="sky__grid" />
      <div className="sky__glow" />
      <div className="sky__grain" />
    </div>
  );
}
