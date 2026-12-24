interface TrailPoint {
  x: number;
  y: number;
  t: number;
}

interface ClickWave {
  x: number;
  y: number;
  t: number;
}

export class LightArcCursor {
  private root: HTMLElement;
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D | null;
  private aura: HTMLElement;
  private points: TrailPoint[] = [];
  private waves: ClickWave[] = [];
  private x = -200;
  private y = -200;
  private visible = false;
  private hover = false;
  private raf = 0;
  private start = performance.now();
  private customActive = false;
  private mediaFine: MediaQueryList | null = null;
  private mediaReduced: MediaQueryList | null = null;
  private onSample?: (x: number, y: number) => void;
  private lastEmit = 0;

  constructor(root: HTMLElement, canvas: HTMLCanvasElement, aura: HTMLElement, onSample?: (x: number, y: number) => void) {
    this.root = root;
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.aura = aura;
    this.onSample = onSample;
    this.mediaFine = window.matchMedia ? window.matchMedia('(hover: hover) and (pointer: fine)') : null;
    this.mediaReduced = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
    this.resize();
    window.addEventListener('resize', this.resize, { passive: true });
    window.addEventListener('pointermove', this.handleMove, { passive: true });
    window.addEventListener('pointerdown', this.handleDown, { passive: true });
    document.addEventListener('mouseleave', this.handleLeave);
    window.addEventListener('blur', this.handleLeave);
    this.syncMode();
    this.mediaFine?.addEventListener?.('change', this.syncMode);
    this.mediaReduced?.addEventListener?.('change', this.syncMode);
    this.raf = requestAnimationFrame(this.draw);
  }

  private syncMode = () => {
    this.customActive = Boolean(this.mediaFine?.matches && !this.mediaReduced?.matches);
    this.root.classList.toggle('has-custom-cursor', this.customActive);
    if (this.mediaReduced?.matches) {
      this.points = [];
      this.aura.classList.remove('is-visible');
    }
  };

  private resize = () => {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = Math.round(window.innerWidth * dpr);
    this.canvas.height = Math.round(window.innerHeight * dpr);
    this.ctx?.setTransform(dpr, 0, 0, dpr, 0, 0);
  };

  private handleMove = (e: PointerEvent) => {
    this.x = e.clientX;
    this.y = e.clientY;
    if (e.pointerType === 'touch') {
      this.aura.classList.remove('is-visible');
      this.customActive = false;
      this.root.classList.remove('has-custom-cursor');
      return;
    }
    if (this.mediaFine && !this.mediaFine.matches && this.customActive) this.syncMode();
    this.visible = true;
    this.aura.classList.add('is-visible');
    this.aura.style.transform = `translate3d(${this.x.toFixed(1)}px, ${this.y.toFixed(1)}px, 0) translate(-50%, -50%)`;
    if (!this.mediaReduced?.matches) {
      const last = this.points[this.points.length - 1];
      if (!last || Math.hypot(last.x - this.x, last.y - this.y) > 2.2) {
        this.points.push({ x: this.x, y: this.y, t: performance.now() });
        if (this.points.length > 34) this.points.shift();
      }
    }
    const now = performance.now();
    if (this.onSample && now - this.lastEmit > 32) {
      this.lastEmit = now;
      this.onSample(this.x, this.y);
    }
  };

  private handleDown = (e: PointerEvent) => {
    if (this.mediaReduced?.matches) return;
    this.waves.push({ x: e.clientX, y: e.clientY, t: performance.now() });
    if (this.waves.length > 12) this.waves.shift();
  };

  private handleLeave = () => {
    this.visible = false;
    this.aura.classList.remove('is-visible');
  };

  setHover(flag: boolean) {
    this.hover = flag;
    this.aura.classList.toggle('is-hover', flag);
  }

  pulse(x = this.x, y = this.y) {
    this.waves.push({ x, y, t: performance.now() });
  }

  private draw = (nowMs: number) => {
    this.raf = requestAnimationFrame(this.draw);
    const ctx = this.ctx;
    if (!ctx) return;
    const w = window.innerWidth;
    const h = window.innerHeight;
    ctx.clearRect(0, 0, w, h);
    const t = (nowMs - this.start) / 1000;

    const cutoff = nowMs - 680;
    while (this.points.length && this.points[0].t < cutoff) this.points.shift();

    if (!this.mediaReduced?.matches && this.points.length > 2) {
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      const n = this.points.length;
      for (let pass = 0; pass < 2; pass += 1) {
        for (let i = 1; i < n; i += 1) {
          const p0 = this.points[i - 1];
          const p1 = this.points[i];
          const age = (nowMs - p1.t) / 680;
          if (age > 1 || age < 0) continue;
          const fade = (1 - age) * (i / n);
          const hue = (t * 70 + i * 11) % 360;
          const alpha = pass === 0 ? fade * 0.8 : fade * 0.95;
          ctx.strokeStyle = pass === 0
            ? `hsla(${hue.toFixed(0)}, 88%, 70%, ${alpha.toFixed(3)})`
            : `hsla(${((hue + 40) % 360).toFixed(0)}, 95%, 90%, ${alpha.toFixed(3)})`;
          ctx.lineWidth = pass === 0 ? Math.max(0.6, 7.5 * fade) : Math.max(0.4, 2.1 * fade);
          ctx.shadowBlur = pass === 0 ? 14 : 4;
          ctx.shadowColor = `hsla(${hue.toFixed(0)}, 90%, 72%, ${alpha.toFixed(3)})`;
          ctx.beginPath();
          ctx.moveTo(p0.x, p0.y);
          const mx = (p0.x + p1.x) * 0.5;
          const my = (p0.y + p1.y) * 0.5;
          ctx.quadraticCurveTo(p0.x, p0.y, mx, my);
          ctx.lineTo(p1.x, p1.y);
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    for (let i = this.waves.length - 1; i >= 0; i -= 1) {
      const wave = this.waves[i];
      // Clamp age >= 0: pointer events during a frame can have performance.now() slightly newer than RAF vsync timestamp
      const rawAge = (nowMs - wave.t) / 720;
      if (rawAge >= 1) {
        this.waves.splice(i, 1);
        continue;
      }
      const age = Math.max(0, rawAge);
      const r = Math.max(1, 12 + age * 78);
      const a = (1 - age) * 0.8;
      const grad = ctx.createLinearGradient(wave.x - r, wave.y - r, wave.x + r, wave.y + r);
      grad.addColorStop(0, `rgba(255, 205, 130, ${a})`);
      grad.addColorStop(0.33, `rgba(246, 150, 214, ${a})`);
      grad.addColorStop(0.66, `rgba(130, 232, 220, ${a})`);
      grad.addColorStop(1, `rgba(176, 152, 255, ${a})`);
      ctx.save();
      ctx.strokeStyle = grad;
      ctx.lineWidth = 2.4 * (1 - age) + 0.5;
      ctx.shadowBlur = 14;
      ctx.shadowColor = `rgba(246, 180, 220, ${a})`;
      ctx.beginPath();
      ctx.arc(wave.x, wave.y, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    if (this.visible && this.customActive) {
      ctx.save();
      ctx.translate(this.x, this.y);
      const radius = this.hover ? 14 : 11;
      const grad = ctx.createLinearGradient(-radius, -radius, radius, radius);
      grad.addColorStop(0, '#ffcf7d');
      grad.addColorStop(0.3, '#ff8fd2');
      grad.addColorStop(0.65, '#7cf0dc');
      grad.addColorStop(1, '#b69cff');
      ctx.strokeStyle = grad;
      ctx.lineWidth = 2.2;
      ctx.shadowBlur = 10;
      ctx.shadowColor = 'rgba(255, 200, 240, 0.8)';
      const spin = t * (this.hover ? 3.4 : 2.1);
      ctx.beginPath();
      ctx.arc(0, 0, radius, spin, spin + Math.PI * 1.35);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, radius + 4, -spin * 0.8, -spin * 0.8 + Math.PI * 0.9);
      ctx.stroke();
      ctx.fillStyle = '#fff9ef';
      ctx.shadowBlur = 12;
      ctx.shadowColor = 'rgba(255, 236, 200, 0.95)';
      ctx.beginPath();
      ctx.arc(0, 0, 2.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  };

  dispose() {
    cancelAnimationFrame(this.raf);
    window.removeEventListener('resize', this.resize);
    window.removeEventListener('pointermove', this.handleMove);
    window.removeEventListener('pointerdown', this.handleDown);
    document.removeEventListener('mouseleave', this.handleLeave);
    window.removeEventListener('blur', this.handleLeave);
    this.mediaFine?.removeEventListener?.('change', this.syncMode);
    this.mediaReduced?.removeEventListener?.('change', this.syncMode);
  }
}
