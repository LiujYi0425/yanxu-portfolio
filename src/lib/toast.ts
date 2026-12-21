export type ToastKind = 'info' | 'success' | 'warn';

export interface ToastItem {
  id: number;
  message: string;
  kind: ToastKind;
}

type Listener = (item: ToastItem) => void;

const listeners = new Set<Listener>();
let seq = 0;

export function toast(message: string, kind: ToastKind = 'info'): void {
  const item: ToastItem = { id: ++seq, message, kind };
  listeners.forEach((listener) => listener(item));
}

export function subscribeToasts(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
