import type { PointerEvent } from 'react';

/** Write pointer-relative CSS variables used by spotlight / bloom / spring card effects. */
export function applyPointer(element: HTMLElement, event: PointerEvent<HTMLElement>, shift = 10): void {
  if (event.pointerType !== 'mouse') return;
  const rect = element.getBoundingClientRect();
  const px = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
  const py = Math.min(1, Math.max(0, (event.clientY - rect.top) / rect.height));
  element.style.setProperty('--mx', `${(px * 100).toFixed(2)}%`);
  element.style.setProperty('--my', `${(py * 100).toFixed(2)}%`);
  element.style.setProperty('--tx', `${((px - 0.5) * shift).toFixed(2)}px`);
  element.style.setProperty('--ty', `${((py - 0.5) * shift).toFixed(2)}px`);
}

export function resetPointer(element: HTMLElement): void {
  element.style.setProperty('--mx', '50%');
  element.style.setProperty('--my', '50%');
  element.style.setProperty('--tx', '0px');
  element.style.setProperty('--ty', '0px');
}

export interface RippleBurstState {
  x: number;
  y: number;
  key: number;
}

export function burstFromEvent(event: PointerEvent<HTMLElement>): RippleBurstState {
  const rect = event.currentTarget.getBoundingClientRect();
  return {
    x: Math.round(event.clientX - rect.left),
    y: Math.round(event.clientY - rect.top),
    key: Date.now(),
  };
}
