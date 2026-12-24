import { WorldEngine } from './engine';

export function bootWorld(): void {
  if (typeof window === 'undefined') return;
  const start = () => {
    const shell = document.querySelector<HTMLElement>('[data-world-shell]');
    if (!shell) return;
    const w = window as unknown as Record<string, unknown>;
    if (w.__PRISM_WORLD_INSTANCE__) return;
    const engine = new WorldEngine(shell);
    w.__PRISM_WORLD_INSTANCE__ = engine;
    engine.init().catch((err: unknown) => {
      const msg = err instanceof Error ? err.message : String(err);
      console.warn('三维世界初始化遇到问题：', msg);
      const step = shell.querySelector<HTMLElement>('[data-loader-step]');
      const loader = shell.querySelector<HTMLElement>('[data-world-loader]');
      if (step) step.textContent = '部分资源未能载入，请刷新重试或前往经典画册';
      if (loader) loader.classList.remove('is-done');
    });
  };
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start, { once: true });
  } else {
    start();
  }
}
