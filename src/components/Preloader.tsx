import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import { useI18n } from '../lib/i18n';
import { usePrefersReducedMotion } from '../lib/hooks';
import { ArrowRight } from './Icons';
import { PrismMark } from './Logo';

/**
 * v2 intro: a glass lens iris. A prism orb and ring load, then the whole glass sheet closes
 * into its centre like a camera aperture, revealing the lit page underneath.
 */
export function Preloader({ onDone }: { onDone: () => void }) {
  const { t } = useI18n();
  const reduced = usePrefersReducedMotion();
  const [count, setCount] = useState(0);
  const [leaving, setLeaving] = useState(false);
  const doneRef = useRef(false);
  const onDoneRef = useRef(onDone);

  useEffect(() => {
    onDoneRef.current = onDone;
  }, [onDone]);

  const finish = useCallback(() => {
    if (doneRef.current) return;
    doneRef.current = true;
    setCount(100);
    setLeaving(true);
    try {
      window.sessionStorage.setItem('prism:visited', '1');
    } catch {
      /* ignore */
    }
    window.setTimeout(
      () => onDoneRef.current(),
      window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 620,
    );
  }, []);

  useEffect(() => {
    if (reduced) {
      finish();
      return;
    }
    let visited = false;
    try {
      visited = window.sessionStorage.getItem('prism:visited') === '1';
    } catch {
      /* ignore */
    }
    const duration = visited ? 500 : 1500;
    const start = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / duration);
      setCount(Math.min(100, Math.round((1 - Math.pow(1 - p, 3)) * 100)));
      if (p < 1) raf = requestAnimationFrame(tick);
      else finish();
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [reduced, finish]);

  return (
    <div
      className={`preloader ${leaving ? 'is-leaving' : ''}`}
      role="status"
      aria-live="polite"
      aria-label={`${t.loader.loading} ${count}%`}
    >
      <div className="preloader__scene">
        <div className="preloader__aurora" aria-hidden="true">
          <span style={{ '--o': 0 } as CSSProperties} />
          <span style={{ '--o': 1 } as CSSProperties} />
          <span style={{ '--o': 2 } as CSSProperties} />
        </div>

        <div className="preloader__top">
          <span className="preloader__brand">PRISM · 2026</span>
          <button type="button" className="preloader__skip glass-pill" onClick={finish}>
            <span>{t.loader.skip}</span>
            <ArrowRight size={14} />
          </button>
        </div>

        <div className="preloader__center">
          <div className="preloader__lens">
            <span className="preloader__ring preloader__ring--a" aria-hidden="true" />
            <span className="preloader__ring preloader__ring--b" aria-hidden="true" />
            <span className="preloader__orb" aria-hidden="true" />
            <div className="preloader__mark">
              <PrismMark size={92} />
            </div>
          </div>
          <div className="preloader__word">
            <span>PRISM</span>
            <small>FLUID LIGHT · GLASS PORTFOLIO</small>
          </div>
          <p className="preloader__note">{t.loader.note}</p>
        </div>

        <div className="preloader__bottom">
          <div className="preloader__bar" aria-hidden="true">
            <span style={{ transform: `scaleX(${count / 100})` }} />
          </div>
          <div className="preloader__meta">
            <span className="preloader__state">
              <i className="pulse-dot" aria-hidden="true" />
              {count >= 100 ? t.loader.ready : t.loader.loading}
            </span>
            <span className="preloader__count" aria-hidden="true">
              {String(count).padStart(3, '0')}
              <small>%</small>
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
