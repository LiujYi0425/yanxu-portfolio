import { useEffect, useRef } from 'react';
import { useI18n } from '../lib/i18n';
import { usePrefersReducedMotion } from '../lib/hooks';

interface InkFieldProps {
  theme: 'light' | 'dark';
  className?: string;
}

const HEX = ['#1F6069', '#C8462C', '#C8912F', '#2F6B50', '#975A74', '#2C4A78'];
const HEX_DARK = ['#4FA3AC', '#E87055', '#E2B45A', '#63AE8D', '#D48CA7', '#7E9AD1'];

const BLOBS = [
  { ax: 0.24, ay: 0.2, fx: 1.0, fy: 0.8, px: 0.1, py: 0.9, r: 0.34, depth: 0.9 },
  { ax: 0.28, ay: 0.24, fx: 0.8, fy: 1.15, px: 1.8, py: 0.4, r: 0.3, depth: 0.6 },
  { ax: 0.22, ay: 0.28, fx: 1.2, fy: 0.7, px: 3.1, py: 2.2, r: 0.3, depth: 0.75 },
  { ax: 0.25, ay: 0.22, fx: 0.9, fy: 0.95, px: 4.4, py: 1.1, r: 0.28, depth: 0.5 },
  { ax: 0.27, ay: 0.25, fx: 0.72, fy: 1.05, px: 5.2, py: 3.4, r: 0.29, depth: 0.65 },
  { ax: 0.24, ay: 0.26, fx: 1.08, fy: 0.86, px: 2.6, py: 5.0, r: 0.3, depth: 0.55 },
];

function withAlpha(hex: string, alpha: number): string {
  const value = hex.replace('#', '');
  const r = parseInt(value.slice(0, 2), 16);
  const g = parseInt(value.slice(2, 4), 16);
  const b = parseInt(value.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/**
 * Canvas 2D "moon window": six pigment clouds drifting like ink in water.
 * - pointer parallax on fine pointers
 * - pauses off-screen and when the tab is hidden
 * - DPR capped at 1.5; static single frame under prefers-reduced-motion
 */
export function InkField({ theme, className }: InkFieldProps) {
  const { t } = useI18n();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const reduced = usePrefersReducedMotion();

  useEffect(() => {
    const canvas = canvasRef.current;
    const host = canvas?.parentElement;
    if (!canvas || !host) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const light = theme === 'light';
    const palette = light ? HEX : HEX_DARK;
    let width = 0;
    let height = 0;
    let raf = 0;
    let running = false;
    let visible = true;
    let last = 0;
    const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
    const specs = Array.from({ length: 22 }, (_, i) => ({
      x: (i * 37.3) % 100,
      y: (i * 61.7 + 13) % 100,
      r: 0.7 + ((i * 13) % 5) * 0.35,
      vx: 0.02 + ((i * 7) % 5) * 0.008,
      vy: -0.015 - ((i * 11) % 4) * 0.006,
      a: 0.16 + ((i * 5) % 4) * 0.05,
    }));

    const resize = () => {
      const rect = host.getBoundingClientRect();
      width = Math.max(1, rect.width);
      height = Math.max(1, rect.height);
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const draw = (time: number, still = false) => {
      const s = Math.min(width, height);
      ctx.clearRect(0, 0, width, height);
      ctx.fillStyle = light ? '#F0E6D5' : '#1B1712';
      ctx.fillRect(0, 0, width, height);

      ctx.globalCompositeOperation = light ? 'multiply' : 'screen';
      BLOBS.forEach((blob, i) => {
        const tt = still ? 0.8 + i * 0.4 : time * 0.000045;
        const cx =
          width * (0.5 + blob.ax * Math.sin(tt * blob.fx * 6 + blob.px + i * 1.3)) +
          pointer.x * 26 * blob.depth;
        const cy =
          height * (0.5 + blob.ay * Math.cos(tt * blob.fy * 6 + blob.py + i * 1.9)) +
          pointer.y * 26 * blob.depth;
        const radius = s * (blob.r + 0.035 * Math.sin(tt * 7 + i * 2.2));
        const gradient = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius);
        const color = palette[i % palette.length];
        gradient.addColorStop(0, withAlpha(color, light ? 0.74 : 0.66));
        gradient.addColorStop(0.5, withAlpha(color, light ? 0.34 : 0.3));
        gradient.addColorStop(1, withAlpha(color, 0));
        ctx.fillStyle = gradient;
        ctx.beginPath();
        ctx.arc(cx, cy, radius, 0, Math.PI * 2);
        ctx.fill();
      });

      // Fine drifting pigment grains
      ctx.globalCompositeOperation = 'source-over';
      specs.forEach((p, i) => {
        const drift = still ? 0 : time * 0.001;
        const x = ((p.x + drift * p.vx * 60 + pointer.x * 6) % 100 + 100) % 100;
        const y = ((p.y + drift * p.vy * 60 + pointer.y * 6) % 100 + 100) % 100;
        ctx.fillStyle = withAlpha(palette[i % palette.length], p.a);
        ctx.beginPath();
        ctx.arc((x / 100) * width, (y / 100) * height, p.r, 0, Math.PI * 2);
        ctx.fill();
      });

      // Concentric ink ripples
      ctx.strokeStyle = light ? 'rgba(29,26,22,0.11)' : 'rgba(240,231,214,0.14)';
      ctx.lineWidth = 1;
      for (let k = 1; k <= 3; k += 1) {
        ctx.beginPath();
        ctx.arc(
          width / 2 + pointer.x * 9,
          height / 2 + pointer.y * 9,
          s * (0.15 + k * 0.095),
          0,
          Math.PI * 2,
        );
        ctx.stroke();
      }
    };

    const loop = (now: number) => {
      if (!running) return;
      pointer.x += (pointer.tx - pointer.x) * 0.055;
      pointer.y += (pointer.ty - pointer.y) * 0.055;
      draw(now - last);
      raf = requestAnimationFrame(loop);
    };

    const start = () => {
      if (running || reduced || !visible || document.hidden) return;
      running = true;
      last = performance.now();
      raf = requestAnimationFrame(loop);
    };

    const stop = () => {
      running = false;
      cancelAnimationFrame(raf);
    };

    resize();
    draw(0, true);

    if (reduced) {
      const ro = new ResizeObserver(() => {
        resize();
        draw(0, true);
      });
      ro.observe(host);
      return () => ro.disconnect();
    }

    const onPointer = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse') return;
      const rect = host.getBoundingClientRect();
      pointer.tx = ((event.clientX - rect.left) / rect.width - 0.5) * 2;
      pointer.ty = ((event.clientY - rect.top) / rect.height - 0.5) * 2;
    };
    const onLeave = () => {
      pointer.tx = 0;
      pointer.ty = 0;
    };

    host.addEventListener('pointermove', onPointer);
    host.addEventListener('pointerleave', onLeave);

    const io = new IntersectionObserver(
      (entries) => {
        visible = entries[0]?.isIntersecting ?? true;
        if (visible) start();
        else stop();
      },
      { threshold: 0.05 },
    );
    io.observe(host);

    const onVisibility = () => {
      if (document.hidden) stop();
      else start();
    };
    document.addEventListener('visibilitychange', onVisibility);

    const ro = new ResizeObserver(() => {
      resize();
      draw(performance.now() - last);
    });
    ro.observe(host);

    start();

    return () => {
      stop();
      ro.disconnect();
      io.disconnect();
      host.removeEventListener('pointermove', onPointer);
      host.removeEventListener('pointerleave', onLeave);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [theme, reduced]);

  return (
    <canvas
      ref={canvasRef}
      className={`ink-field ${className ?? ''}`}
      role="img"
      aria-label={t.hero.moonAlt}
    />
  );
}
