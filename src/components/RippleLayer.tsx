import { useEffect, useRef } from 'react';
import { usePrefersReducedMotion } from '../lib/hooks';
import type { Mood } from '../types';

interface Ring {
  x: number;
  y: number;
  r: number;
  max: number;
  alpha: number;
  color: string;
  width: number;
}

const COLORS: Record<Mood, string[]> = {
  oat: ['#8FA98C', '#D9956F', '#E3C77A', '#9BB7C9', '#B9A7C9', '#D9A3A6', '#84B8A8'],
  porcelain: ['#9DC5DA', '#9CCBB7', '#E6D48F', '#B7B3DB', '#E4B4BF', '#94C7C2', '#E5AA8F'],
  clay: ['#A8AD7C', '#D69A78', '#DDBB6C', '#93A6BC', '#D6A5A0', '#B79B82', '#8FBAA5'],
};

/** Water-drop ripples on click — Canvas 2D, mouse only, zero idle cost. */
export function RippleLayer({ mood }: { mood: Mood }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const reduced = usePrefersReducedMotion();

  useEffect(() => {
    if (reduced) return;
    const canvas = canvasRef.current;
    if (!canvas || window.matchMedia('(pointer: coarse)').matches) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const rings: Ring[] = [];
    let raf = 0;
    let active = false;

    const resize = () => {
      canvas.width = Math.floor(window.innerWidth * dpr);
      canvas.height = Math.floor(window.innerHeight * dpr);
      canvas.style.width = `${window.innerWidth}px`;
      canvas.style.height = `${window.innerHeight}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const paint = () => {
      ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
      for (let i = rings.length - 1; i >= 0; i -= 1) {
        const ring = rings[i];
        ring.r += Math.max(1.1, (ring.max - ring.r) * 0.075);
        ring.alpha *= 0.955;
        if (ring.alpha < 0.01 || ring.r > ring.max * 1.02) {
          rings.splice(i, 1);
          continue;
        }
        ctx.beginPath();
        ctx.strokeStyle = ring.color;
        ctx.globalAlpha = ring.alpha;
        ctx.lineWidth = ring.width;
        ctx.arc(ring.x, ring.y, ring.r, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      if (rings.length > 0) {
        raf = requestAnimationFrame(paint);
      } else {
        active = false;
        ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
      }
    };

    const onDown = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse') return;
      const palette = COLORS[mood];
      const color = palette[Math.floor(Math.random() * palette.length)];
      [70, 130, 200].forEach((max, index) => {
        rings.push({
          x: event.clientX,
          y: event.clientY,
          r: 4 + index * 2,
          max,
          alpha: 0.34 - index * 0.07,
          color,
          width: 1.4,
        });
      });
      if (!active) {
        active = true;
        raf = requestAnimationFrame(paint);
      }
    };

    window.addEventListener('resize', resize);
    window.addEventListener('pointerdown', onDown, { passive: true });
    return () => {
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointerdown', onDown);
      cancelAnimationFrame(raf);
    };
  }, [mood, reduced]);

  if (reduced) return null;
  return <canvas className="ripple-layer" ref={canvasRef} aria-hidden="true" />;
}
