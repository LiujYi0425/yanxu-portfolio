import { useEffect, useId, useRef } from 'react';
import { useI18n } from '../lib/i18n';
import { useScrollLock } from '../lib/hooks';
import { CloseIcon, ShieldIcon } from './Icons';

export function PrivacyDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useI18n();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useScrollLock(open);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  const close = () => dialogRef.current?.close();

  return (
    <dialog
      ref={dialogRef}
      className="privacy-dialog"
      aria-labelledby={titleId}
      onClose={onClose}
      onClick={(event) => {
        if (event.target === dialogRef.current) close();
      }}
    >
      <div className="privacy-panel glass-strong">
        <button type="button" className="glass-btn dialog-close" onClick={close} aria-label={t.common.close}>
          <CloseIcon size={20} />
        </button>
        <span className="privacy-panel__icon" aria-hidden="true">
          <ShieldIcon size={24} />
        </span>
        <p className="eyebrow">
          <i className="eyebrow__dot" aria-hidden="true" />
          COOKIES · LOCAL STORAGE · PRIVACY
        </p>
        <h2 id={titleId}>{t.privacy.title}</h2>
        <div className="privacy-panel__body">
          {t.privacy.body.map((paragraph) => (
            <p key={paragraph}>{paragraph}</p>
          ))}
        </div>
        <button type="button" className="btn btn-primary btn--md" onClick={close}>
          {t.privacy.close}
        </button>
      </div>
    </dialog>
  );
}
