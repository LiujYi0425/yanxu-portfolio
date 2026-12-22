import { useEffect, useRef } from 'react';
import { useI18n } from '../lib/i18n';
import { useScrollLock } from '../lib/hooks';
import { CloseIcon } from './Icons';

export function PrivacyDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useI18n();
  const dialogRef = useRef<HTMLDialogElement>(null);
  useScrollLock(open);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      className="privacy-dialog drawer"
      aria-labelledby="privacy-title"
      onClose={onClose}
      onClick={(event) => {
        if (event.target === dialogRef.current) dialogRef.current?.close();
      }}
    >
      <div className="drawer-panel glass-strong privacy-panel">
        <button type="button" className="icon-btn drawer-close" onClick={() => dialogRef.current?.close()} aria-label={t.privacy.close}>
          <CloseIcon size={19} />
        </button>
        <p className="eyebrow"><i className="eyebrow__dot" aria-hidden="true" />{t.cookie.prefsEn}</p>
        <h2 id="privacy-title">{t.privacy.title}</h2>
        <div className="privacy-list">
          {t.privacy.body.map((paragraph, index) => (
            <p key={paragraph.slice(0, 24)}>
              <span aria-hidden="true">0{index + 1}</span>
              {paragraph}
            </p>
          ))}
        </div>
        <button type="button" className="btn btn-primary btn--md" onClick={() => dialogRef.current?.close()}>
          {t.privacy.close}
        </button>
      </div>
    </dialog>
  );
}
