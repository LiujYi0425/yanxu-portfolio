import { useI18n } from '../lib/i18n';

interface SealProps {
  size?: number;
  className?: string;
}

/** The studio seal: an inkstone-square holding a monogram “Y” and a sun dot. */
export function SealMark({ size = 40, className }: SealProps) {
  return (
    <svg
      className={`seal-mark ${className ?? ''}`}
      width={size}
      height={size}
      viewBox="0 0 64 64"
      aria-hidden="true"
      focusable="false"
    >
      <rect className="seal-bg" x="2" y="2" width="60" height="60" rx="14" />
      <rect className="seal-frame" x="8" y="8" width="48" height="48" rx="9" />
      <path className="seal-y" d="M21 19.5 32 33l11-13.5" />
      <path className="seal-y seal-y2" d="M32 33v13" />
      <circle className="seal-dot" cx="45.5" cy="44.5" r="4.2" />
    </svg>
  );
}

export function Logo({ compact = false }: { compact?: boolean }) {
  const { L } = useI18n();
  return (
    <span className="brand-lockup">
      <SealMark size={compact ? 34 : 42} />
      {!compact && (
        <span className="brand-word">
          <strong>{L({ zh: '砚序', en: 'YANXU' })}</strong>
          <small>YANXU · ATELIER</small>
        </span>
      )}
    </span>
  );
}
