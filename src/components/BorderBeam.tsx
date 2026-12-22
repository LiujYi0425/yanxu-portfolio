import type { CSSProperties } from 'react';
import { motion, type MotionStyle, type Transition } from 'motion/react';

/**
 * BorderBeam — adapted from Magic UI (MIT License, Copyright (c) Magic UI).
 * Source: https://github.com/magicuidesign/magicui/blob/main/apps/www/registry/magicui/border-beam.tsx
 * Changes for this project: Tailwind utility classes replaced with `.border-beam` CSS,
 * colours driven by the active atmosphere tokens, and reduced-motion handled in CSS.
 */
interface BorderBeamProps {
  size?: number;
  duration?: number;
  delay?: number;
  colorFrom?: string;
  colorTo?: string;
  transition?: Transition;
  className?: string;
  style?: CSSProperties;
  reverse?: boolean;
  initialOffset?: number;
  borderWidth?: number;
}

export function BorderBeam({
  size = 64,
  duration = 7,
  delay = 0,
  colorFrom = 'var(--ca)',
  colorTo = 'var(--cb)',
  transition,
  className = '',
  style,
  reverse = false,
  initialOffset = 0,
  borderWidth = 1.5,
}: BorderBeamProps) {
  return (
    <div
      className={`border-beam ${className}`}
      style={{ '--beam-width': `${borderWidth}px` } as CSSProperties}
      aria-hidden="true"
    >
      <motion.div
        className="border-beam__runner"
        style={
          {
            width: size,
            height: size,
            offsetPath: `rect(0 auto auto 0 round ${size}px)`,
            '--beam-from': colorFrom,
            '--beam-to': colorTo,
            ...style,
          } as MotionStyle
        }
        initial={{ offsetDistance: `${initialOffset}%` }}
        animate={{
          offsetDistance: reverse
            ? [`${100 - initialOffset}%`, `${-initialOffset}%`]
            : [`${initialOffset}%`, `${100 + initialOffset}%`],
        }}
        transition={{
          repeat: Infinity,
          ease: 'linear',
          duration,
          delay: -delay,
          ...transition,
        }}
      />
    </div>
  );
}
