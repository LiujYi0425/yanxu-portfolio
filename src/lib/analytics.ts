/**
 * Privacy-friendly analytics bridge.
 * Events are dispatched as DOM CustomEvents (no network calls on their own).
 * If Umami (or any compatible script) exposes window.umami, events are forwarded.
 */
type UmamiWindow = Window & {
  umami?: { track?: (event: string, data?: Record<string, unknown>) => void };
};

export function track(event: string, data?: Record<string, unknown>): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent('prism:track', { detail: { event, data } }));
  try {
    (window as UmamiWindow).umami?.track?.(event, data);
  } catch {
    /* analytics must never break the experience */
  }
}
