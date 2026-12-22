import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { COOKIE_KEY } from '../lib/moods';
import { useI18n } from '../lib/i18n';
import { ShieldIcon } from './Icons';

/** Cookie / local-storage notice — matte frosted note with expandable drawer and ripple buttons. */
export function CookieNotice({ onOpenPrivacy }: { onOpenPrivacy: () => void }) {
  const { t } = useI18n();
  const [visible, setVisible] = useState(false);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    let acknowledged = false;
    try {
      acknowledged = window.localStorage.getItem(COOKIE_KEY) === 'accepted';
    } catch {
      /* ignore */
    }
    if (acknowledged) return;
    let timer = 0;
    const maybeShow = () => {
      if (window.scrollY > window.innerHeight * 0.4) {
        timer = window.setTimeout(() => setVisible(true), 420);
        window.removeEventListener('scroll', maybeShow);
      }
    };
    maybeShow();
    window.addEventListener('scroll', maybeShow, { passive: true });
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('scroll', maybeShow);
    };
  }, []);

  const accept = () => {
    setVisible(false);
    setExpanded(false);
    try {
      window.localStorage.setItem(COOKIE_KEY, 'accepted');
    } catch {
      /* ignore */
    }
  };

  const prefs = [
    { title: t.cookie.prefsEssential, desc: t.cookie.prefsEssentialDesc },
    { title: t.cookie.prefsLocal, desc: t.cookie.prefsLocalDesc },
    { title: t.cookie.prefsNoTrack, desc: t.cookie.prefsNoTrackDesc },
  ];

  return (
    <AnimatePresence>
      {visible && (
        <motion.aside
          className={`cookie-note glass-strong ${expanded ? 'is-expanded' : ''}`}
          role="region"
          aria-label={t.cookie.label}
          initial={{ opacity: 0, y: 26, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 18, scale: 0.96 }}
          transition={{ type: 'spring', stiffness: 300, damping: 26 }}
        >
          <span className="cookie-note__zh" lang="zh-Hans" aria-hidden="true">{t.accents.cookie}</span>
          <div className="cookie-note__top">
            <span className="cookie-note__icon" aria-hidden="true"><ShieldIcon size={18} /></span>
            <p>{t.cookie.text}</p>
          </div>
          <div className="cookie-note__actions">
            <button type="button" className="btn btn-primary btn--xs ripple-btn" onClick={accept}>
              {t.cookie.accept}
            </button>
            <button
              type="button"
              className="btn btn-glass btn--xs"
              aria-expanded={expanded}
              onClick={() => setExpanded((prev) => !prev)}
            >
              {expanded ? t.cookie.collapse : t.cookie.customize}
            </button>
          </div>

          <AnimatePresence initial={false}>
            {expanded && (
              <motion.div
                className="cookie-note__drawer"
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ type: 'spring', stiffness: 260, damping: 30 }}
              >
                <p className="mini-label">{t.cookie.prefsEn}</p>
                <p className="cookie-note__intro">{t.cookie.prefsBody}</p>
                <ul>
                  {prefs.map((pref, index) => (
                    <li key={pref.title}>
                      <span className={`cookie-pref__dot accent-a${index + 3}`} aria-hidden="true" />
                      <div>
                        <strong>{pref.title}</strong>
                        <p>{pref.desc}</p>
                      </div>
                    </li>
                  ))}
                </ul>
                <button type="button" className="link-btn" onClick={onOpenPrivacy}>
                  {t.cookie.details}
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.aside>
      )}
    </AnimatePresence>
  );
}
