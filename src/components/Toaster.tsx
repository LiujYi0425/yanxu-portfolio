import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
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
      }, 3800);
      timers.set(item.id, timer);
    });
    return () => {
      unsubscribe();
      timers.forEach((timer) => window.clearTimeout(timer));
    };
  }, []);

  return (
    <div className="toaster" role="status" aria-live="polite" aria-atomic="false">
      <AnimatePresence>
        {items.map((item) => (
          <motion.div
            key={item.id}
            className={`toast glass-strong toast--${item.kind}`}
            initial={{ opacity: 0, y: 18, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.96 }}
            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
          >
            <span className="toast__mark" aria-hidden="true" />
            <p>{item.message}</p>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
