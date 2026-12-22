import type { ComponentType } from 'react';
import { ArrowUpRight, ClockIcon, CopyIcon, FlagIcon, LayersIcon, PrinterIcon, SparkleIcon, TrophyIcon } from './Icons';

export const PrismIcon = ({ size = 48 }: { size?: number; className?: string }) => (
  <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true" focusable="false">
    <path d="M32 7 55 32 32 57 9 32Z" stroke="currentColor" strokeWidth="2" />
    <path d="M32 7v50M9 32h46" stroke="currentColor" strokeOpacity=".45" strokeWidth="1.4" />
    <circle cx="32" cy="32" r="5.5" fill="currentColor" />
  </svg>
);

export const iconMap: Record<string, ComponentType<{ size?: number }>> = {
  layers: LayersIcon,
  trophy: TrophyIcon,
  sparkle: SparkleIcon,
  flag: FlagIcon,
  clock: ClockIcon,
  copy: CopyIcon,
  printer: PrinterIcon,
  external: ArrowUpRight,
};
