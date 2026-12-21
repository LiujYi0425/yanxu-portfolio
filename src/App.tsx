import { useCallback, useEffect, useState } from 'react';
import { I18nProvider, useI18n } from './lib/i18n';
import { useScrollLock } from './lib/hooks';
import { Preloader } from './components/Preloader';
import { Header } from './components/Header';
import { Hero } from './components/Hero';
import { Marquee } from './components/Marquee';
import { Preface } from './components/Preface';
import { Works } from './components/Works';
import { Honors } from './components/Honors';
import { Vitae } from './components/Vitae';
import { Archive } from './components/Archive';
import { Contact } from './components/Contact';
import { Footer } from './components/Footer';
import { Toaster } from './components/Toaster';

type Theme = 'light' | 'dark';
const THEME_KEY = 'yanxu:theme';

function readTheme(): Theme {
  try {
    const saved = window.localStorage.getItem(THEME_KEY);
    if (saved === 'light' || saved === 'dark') return saved;
  } catch {
    /* ignore */
  }
  return 'light';
}

function AppShell() {
  const { t } = useI18n();
  const [theme, setTheme] = useState<Theme>(readTheme);
  const [booted, setBooted] = useState(false);

  useScrollLock(!booted);

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = theme;
    root.style.colorScheme = theme;
    try {
      window.localStorage.setItem(THEME_KEY, theme);
    } catch {
      /* ignore */
    }
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', theme === 'light' ? '#F2E9D9' : '#16130F');
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'light' ? 'dark' : 'light'));
  }, []);

  /* Reveal-on-scroll for [data-reveal], including nodes added later (e.g. filtered works). */
  useEffect(() => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const pending = () =>
      Array.from(document.querySelectorAll<HTMLElement>('[data-reveal]:not(.is-inview)'));

    if (!('IntersectionObserver' in window) || reduce) {
      pending().forEach((el) => el.classList.add('is-inview'));
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-inview');
            observer.unobserve(entry.target);
          }
        });
      },
      { rootMargin: '0px 0px -7% 0px', threshold: 0.06 },
    );

    const observeAll = () => pending().forEach((el) => observer.observe(el));
    observeAll();

    const mutation = new MutationObserver(() => observeAll());
    mutation.observe(document.body, { childList: true, subtree: true });

    return () => {
      observer.disconnect();
      mutation.disconnect();
    };
  }, []);

  return (
    <div className={`app ${booted ? 'is-booted' : ''}`}>
      <a className="skip-link" href="#main">
        {t.skip}
      </a>

      {!booted && <Preloader onDone={() => setBooted(true)} />}

      <Header theme={theme} onToggleTheme={toggleTheme} />

      <main id="main" tabIndex={-1}>
        <Hero theme={theme} />
        <Marquee />
        <Preface />
        <Works />
        <Honors />
        <Vitae />
        <Archive />
        <Contact />
      </main>

      <Footer />
      <Toaster />
    </div>
  );
}

export default function App() {
  return (
    <I18nProvider>
      <AppShell />
    </I18nProvider>
  );
}
