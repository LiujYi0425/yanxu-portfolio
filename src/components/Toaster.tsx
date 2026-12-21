import { useEffect, useState } from 'react';
import { subscribeToasts, type ToastItem } from '../lib/toast';

export function Toaster() {
  const [items, setItems] = useState<ToastItem[]>([]);

  useEffect(() => {
    const timers = new Map<number, number>();
    const unsubscribe = subscribeToasts((item) => {
      setItems((prev) => [...prev.slice(-2), item]);
      const timer = window.setTimeout(() => {
        setItems((prev) => prev.filter((entry) => entry.id !== item.id));
        timers.delete(item.id);
      }, 3600);
      timers.set(item.id, timer);
    });
    return () => {
      unsubscribe();
      timers.forEach((timer) => window.clearTimeout(timer));
    };
  }, []);

  return (
    <div className="toaster" role="status" aria-live="polite" aria-atomic="false">
      {items.map((item) => (
        <div key={item.id} className={`toast toast--${item.kind}`}>
          <span className="toast-mark" aria-hidden="true" />
          <p>{item.message}</p>
        </div>
      ))}
    </div>
  );
}
