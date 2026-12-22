import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { COOKIE_KEY } from '../lib/atmospheres';
import { useI18n } from '../lib/i18n';
import { ShieldIcon } from './Icons';

/** Cookie / local-storage preference notice — floating glassmorphism module. */
export function CookieNotice({ onOpenPrivacy }: { onOpenPrivacy: () => void }) {
  const { t } = useI18n();
  const [visible, setVisible] = useState(false);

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
      if (window.scrollY > window.innerHeight * 0.45) {
        timer = window.setTimeout(() => setVisible(true), 450);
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
    try {
      window.localStorage.setItem(COOKIE_KEY, 'accepted');
    } catch {
      /* ignore */
    }
  };

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          className="cookie-note glass-strong"
          role="region"
          aria-label={t.cookie.label}
          initial={{ opacity: 0, y: 24, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 16, scale: 0.96 }}
          transition={{ type: 'spring', stiffness: 300, damping: 28 }}
        >
          <span className="cookie-note__icon" aria-hidden="true">
            <ShieldIcon size={18} />
          </span>
          <p>{t.cookie.text}</p>
          <div className="cookie-note__actions">
            <button type="button" className="btn btn-primary btn--xs" onClick={accept}>
              {t.cookie.accept}
            </button>
            <button type="button" className="btn btn-glass btn--xs" onClick={onOpenPrivacy}>
              {t.cookie.details}
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
