import { useCallback, useEffect, useState } from 'react';
import { MotionConfig } from 'motion/react';
import { I18nProvider, useI18n } from './lib/i18n';
import { useScrollLock } from './lib/hooks';
import { MOOD_COLORS, MOOD_KEY, readMood } from './lib/moods';
import { useSmoothScroll } from './lib/useSmoothScroll';
import { worksData } from './lib/content';
import type { Mood } from './types';
import { Background } from './components/Background';
import { RippleLayer } from './components/RippleLayer';
import { Preloader } from './components/Preloader';
import { Header } from './components/Header';
import { Hero } from './components/Hero';
import { Works } from './components/Works';
import { Honors } from './components/Honors';
import { About } from './components/About';
import { Journey } from './components/Journey';
import { Vault } from './components/Vault';
import { Contact } from './components/Contact';
import { Footer } from './components/Footer';
import { WorkDialog } from './components/WorkDialog';
import { OverviewDialog } from './components/OverviewDialog';
import { PrivacyDialog } from './components/PrivacyDialog';
import { CookieNotice } from './components/CookieNotice';
import { Toaster } from './components/Toaster';

function AppShell() {
  const { t } = useI18n();
  const [booted, setBooted] = useState(false);
  const [mood, setMood] = useState<Mood>(readMood);
  const [overviewOpen, setOverviewOpen] = useState(false);
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [activeWorkId, setActiveWorkId] = useState<string | null>(null);

  useScrollLock(!booted);
  useSmoothScroll();

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.mood = mood;
    root.style.colorScheme = 'light';
    try {
      window.localStorage.setItem(MOOD_KEY, mood);
    } catch {
      /* ignore */
    }
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', MOOD_COLORS[mood]);
  }, [mood]);

  const openOverview = useCallback(() => setOverviewOpen(true), []);
  const openPrivacy = useCallback(() => setPrivacyOpen(true), []);
  const activeWork = activeWorkId
    ? worksData.items.find((work) => work.id === activeWorkId) ?? null
    : null;

  return (
    <div className={`app ${booted ? 'is-booted' : ''}`}>
      <a className="skip-link glass-pill" href="#main">{t.skip}</a>
      {!booted && <Preloader onDone={() => setBooted(true)} />}
      <Background mood={mood} />
      <RippleLayer mood={mood} />

      <Header mood={mood} onMood={setMood} onOpenOverview={openOverview} />

      <main id="main" tabIndex={-1}>
        <Hero onOpenOverview={openOverview} onOpenWork={setActiveWorkId} />
        <Works onOpenWork={setActiveWorkId} />
        <Honors />
        <About />
        <Journey />
        <Vault />
        <Contact onOpenPrivacy={openPrivacy} />
      </main>

      <Footer onOpenPrivacy={openPrivacy} />

      <WorkDialog
        work={activeWork}
        works={worksData.items}
        onClose={() => setActiveWorkId(null)}
        onNavigate={setActiveWorkId}
      />
      <OverviewDialog open={overviewOpen} onClose={() => setOverviewOpen(false)} onOpenWork={setActiveWorkId} />
      <PrivacyDialog open={privacyOpen} onClose={() => setPrivacyOpen(false)} />
      <CookieNotice onOpenPrivacy={openPrivacy} />
      <Toaster />
    </div>
  );
}

export default function App() {
  return (
    <I18nProvider>
      <MotionConfig reducedMotion="user">
        <AppShell />
      </MotionConfig>
    </I18nProvider>
  );
}
