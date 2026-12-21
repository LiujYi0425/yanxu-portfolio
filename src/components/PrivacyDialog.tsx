import { useEffect, useId, useRef } from 'react';
import { useI18n } from '../lib/i18n';
import { useScrollLock } from '../lib/hooks';
import { CloseIcon } from './Icons';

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
      <div className="privacy-box">
        <button type="button" className="dialog-close" onClick={close} aria-label={t.common.close}>
          <CloseIcon size={22} />
        </button>
        <p className="eyebrow">
          <span aria-hidden="true">§</span> PRIVACY · 隐私
        </p>
        <h2 id={titleId}>{t.privacy.title}</h2>
        <div className="privacy-body">
          {t.privacy.body.map((paragraph) => (
            <p key={paragraph}>{paragraph}</p>
          ))}
        </div>
        <button type="button" className="btn btn--ink btn--md" onClick={close}>
          {t.privacy.close}
        </button>
      </div>
    </dialog>
  );
}
