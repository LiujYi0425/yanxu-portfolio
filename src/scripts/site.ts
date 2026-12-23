/** Tiny site-wide progressive enhancement: mobile menu, palette, copy email, placeholder links. */
import { copyText } from '../lib/clipboard';

const MOOD_KEY = 'prism:mood';
const moods = ['oat', 'porcelain', 'clay'] as const;
type Mood = (typeof moods)[number];
const themeColors: Record<Mood, string> = { oat: '#F4F6FF', porcelain: '#F1FAFF', clay: '#FFF7F1' };

function isMood(value: unknown): value is Mood {
  return typeof value === 'string' && (moods as readonly string[]).includes(value);
}

function applyMood(mood: Mood, persist = true): void {
  const root = document.documentElement;
  root.dataset.mood = mood;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', themeColors[mood]);
  document.querySelectorAll<HTMLButtonElement>('[data-mood-option]').forEach((button) => {
    button.setAttribute('aria-pressed', String(button.dataset.moodOption === mood));
  });
  if (persist) {
    try { window.localStorage.setItem(MOOD_KEY, mood); } catch { /* ignore */ }
  }
}

function initMood(): void {
  let saved: string | null = null;
  try { saved = window.localStorage.getItem(MOOD_KEY); } catch { /* ignore */ }
  applyMood(isMood(saved) ? saved : 'oat', false);
  document.querySelectorAll<HTMLButtonElement>('[data-mood-option]').forEach((button) => {
    button.addEventListener('click', () => {
      const mood = button.dataset.moodOption;
      if (isMood(mood)) applyMood(mood);
    });
  });
}

let statusTimer = 0;
function showStatus(message: string | undefined): void {
  const el = document.querySelector<HTMLElement>('[data-site-status]');
  if (!el || !message) return;
  el.textContent = message;
  el.classList.add('is-visible');
  window.clearTimeout(statusTimer);
  statusTimer = window.setTimeout(() => el.classList.remove('is-visible'), 3600);
}

function initMenu(): void {
  const dialog = document.querySelector<HTMLDialogElement>('#mobile-menu');
  const openBtn = document.querySelector<HTMLButtonElement>('[data-menu-open]');
  if (!dialog || !openBtn) return;
  const close = () => { if (dialog.open) dialog.close(); };
  openBtn.addEventListener('click', () => {
    if (!dialog.open) dialog.showModal();
    openBtn.setAttribute('aria-expanded', 'true');
  });
  dialog.querySelectorAll('[data-menu-close]').forEach((el) => el.addEventListener('click', close));
  dialog.querySelectorAll('a[href]').forEach((link) => link.addEventListener('click', close));
  dialog.addEventListener('click', (event) => { if (event.target === dialog) close(); });
  dialog.addEventListener('close', () => openBtn.setAttribute('aria-expanded', 'false'));
  dialog.addEventListener('cancel', () => openBtn.setAttribute('aria-expanded', 'false'));
}

function initCopy(): void {
  document.addEventListener('click', async (event) => {
    const target = (event.target as HTMLElement | null)?.closest<HTMLButtonElement>('[data-copy-email]');
    if (!target) return;
    const email = target.dataset.copyEmail;
    if (!email) return;
    const ok = await copyText(email);
    const status = document.querySelector<HTMLElement>('[data-site-status]');
    showStatus(ok ? status?.dataset.copied : status?.dataset.copyfail);
  });
}

function initPlaceholderLinks(): void {
  document.addEventListener('click', (event) => {
    const target = (event.target as HTMLElement | null)?.closest<HTMLAnchorElement>('[data-placeholder-link]');
    if (!target) return;
    event.preventDefault();
    showStatus(target.dataset.placeholderMessage || document.querySelector<HTMLElement>('[data-site-status]')?.dataset.placeholder);
  });
}

initMood();
initMenu();
initCopy();
initPlaceholderLinks();
