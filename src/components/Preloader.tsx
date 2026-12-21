import { useCallback, useEffect, useRef, useState } from 'react';
import { useI18n } from '../lib/i18n';
import { usePrefersReducedMotion } from '../lib/hooks';
import { SealMark } from './Logo';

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
      window.sessionStorage.setItem('yanxu:visited', '1');
    } catch {
      /* ignore */
    }
    window.setTimeout(
      () => onDoneRef.current(),
      window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 560,
    );
  }, []);

  useEffect(() => {
    if (reduced) {
      finish();
      return;
    }
    let visited = false;
    try {
      visited = window.sessionStorage.getItem('yanxu:visited') === '1';
    } catch {
      /* ignore */
    }
    const duration = visited ? 420 : 1750;
    const start = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      setCount(Math.min(100, Math.round(eased * 100)));
      if (p < 1) raf = requestAnimationFrame(tick);
      else finish();
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [reduced, finish]);

  const padded = String(count).padStart(3, '0');

  return (
    <div
      className={`preloader ${leaving ? 'is-leaving' : ''}`}
      role="status"
      aria-live="polite"
      aria-label={`${t.loader.loading} ${count}%`}
    >
      <div className="preloader-inner">
        <div className="preloader-top">
          <span className="preloader-issue">VOL. 01 — {t.loader.opening}</span>
          <button type="button" className="preloader-skip" onClick={finish}>
            {t.loader.skip}
            <span aria-hidden="true">→</span>
          </button>
        </div>

        <div className="preloader-center">
          <div className="preloader-seal">
            <SealMark size={112} />
          </div>
          <div className="preloader-title">
            <span className="preloader-name">砚序</span>
            <span className="preloader-roman">Y A N X U</span>
          </div>
          <p className="preloader-note">{t.loader.note}</p>
        </div>

        <div className="preloader-bottom">
          <div className="preloader-bar" aria-hidden="true">
            <span style={{ transform: `scaleX(${count / 100})` }} />
          </div>
          <div className="preloader-meta">
            <span className="preloader-state">
              {count >= 100 ? t.loader.ready : t.loader.loading}
            </span>
            <span className="preloader-count" aria-hidden="true">
              {padded}
              <small>%</small>
            </span>
          </div>
        </div>
      </div>
      <div className="preloader-curtain preloader-curtain--1" aria-hidden="true" />
      <div className="preloader-curtain preloader-curtain--2" aria-hidden="true" />
      <div className="preloader-curtain preloader-curtain--3" aria-hidden="true" />
    </div>
  );
}
