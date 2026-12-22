import { useCallback, useEffect, useRef, useState } from 'react';
import { useI18n } from '../lib/i18n';
import { usePrefersReducedMotion } from '../lib/hooks';
import { ArrowRight } from './Icons';
import { PrismMark } from './Logo';

/** Light intro: a paper sheet blooms with pastel pigment, then parts to reveal the page. */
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
      window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 520,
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
    const duration = visited ? 450 : 1250;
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
      <div className="preloader__paper" aria-hidden="true" />
      <div className="preloader__bloom" aria-hidden="true">
        <i />
        <i />
        <i />
      </div>
      <div className="preloader__inner">
        <div className="preloader__mark">
          <PrismMark size={76} />
        </div>
        <span className="preloader__word">PRISM</span>
        <p className="preloader__note">{t.loader.note}</p>
        <div className="preloader__bar" aria-hidden="true">
          <span style={{ transform: `scaleX(${count / 100})` }} />
        </div>
        <div className="preloader__meta">
          <span>
            <i className="pulse-dot" aria-hidden="true" />
            {count >= 100 ? t.loader.ready : t.loader.loading}
          </span>
          <span>{String(count).padStart(3, '0')}%</span>
        </div>
      </div>
      <button type="button" className="preloader__skip glass-pill" onClick={finish}>
        <span>{t.loader.skip}</span>
        <ArrowRight size={14} />
      </button>
    </div>
  );
}
