import type { CSSProperties } from 'react';
import type { RippleBurstState } from '../lib/pointer';

/** Concentric water rings expanding from the click position (matte pastel version). */
export function RippleBurst({ burst }: { burst: RippleBurstState | null }) {
  if (!burst) return null;
  return (
    <span
      key={burst.key}
      className="ripple-burst"
      style={{ '--rx': `${burst.x}px`, '--ry': `${burst.y}px` } as CSSProperties}
      aria-hidden="true"
    >
      <i />
      <i />
      <i />
    </span>
  );
}
