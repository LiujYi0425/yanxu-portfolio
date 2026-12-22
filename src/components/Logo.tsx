import { useI18n } from '../lib/i18n';

export function PrismMark({ size = 38, className = '' }: { size?: number; className?: string }) {
  return (
    <svg
      className={`prism-mark ${className}`}
      width={size}
      height={size}
      viewBox="0 0 56 56"
      aria-hidden="true"
      focusable="false"
    >
      <rect className="prism-mark__tile" x="2" y="2" width="52" height="52" rx="17" />
      <path className="prism-mark__orbit" d="M28 8.5c10.8 0 19.5 8.7 19.5 19.5S38.8 47.5 28 47.5 8.5 38.8 8.5 28 17.2 8.5 28 8.5Z" />
      <path className="prism-mark__prism" d="M28 14.5 41 28 28 41.5 15 28Z" />
      <path className="prism-mark__beam" d="M28 14.5 28 28 41 28" />
      <circle className="prism-mark__core" cx="28" cy="28" r="3.6" />
      <circle className="prism-mark__spark" cx="43" cy="14" r="2.2" />
    </svg>
  );
}

export function Logo({ compact = false }: { compact?: boolean }) {
  const { L } = useI18n();
  return (
    <span className="logo" aria-label={`${L({ zh: 'PRISM', en: 'PRISM' })} — ${L({ zh: '个人作品集', en: 'Portfolio' })}`}>
      <PrismMark size={compact ? 32 : 38} />
      {!compact && (
        <span className="logo__text">
          <span className="logo__word">PRISM</span>
          <span className="logo__sub">PORTFOLIO</span>
        </span>
      )}
    </span>
  );
}
