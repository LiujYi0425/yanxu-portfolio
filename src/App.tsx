import { useCallback, useEffect, useState } from 'react';
import { MotionConfig } from 'motion/react';
import { I18nProvider, useI18n } from './lib/i18n';
import { useScrollLock } from './lib/hooks';
import { ATMOSPHERE_KEY, readAtmosphere } from './lib/atmospheres';
import { worksData } from './lib/content';
import type { Atmosphere } from './types';
import { Background } from './components/Background';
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

const THEME_COLORS: Record<Atmosphere, string> = {
  aurora: '#070818',
  solstice: '#12090b',
  abyss: '#04101a',
};

function AppShell() {
  const { t } = useI18n();
  const [booted, setBooted] = useState(false);
  const [atmosphere, setAtmosphere] = useState<Atmosphere>(readAtmosphere);
  const [overviewOpen, setOverviewOpen] = useState(false);
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [activeWorkId, setActiveWorkId] = useState<string | null>(null);

  useScrollLock(!booted);

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.atmosphere = atmosphere;
    root.style.colorScheme = 'dark';
    try {
      window.localStorage.setItem(ATMOSPHERE_KEY, atmosphere);
    } catch {
      /* ignore */
    }
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', THEME_COLORS[atmosphere]);
  }, [atmosphere]);

  const openOverview = useCallback(() => setOverviewOpen(true), []);
  const openPrivacy = useCallback(() => setPrivacyOpen(true), []);
  const activeWork = activeWorkId
    ? worksData.items.find((work) => work.id === activeWorkId) ?? null
    : null;

  return (
    <div className={`app ${booted ? 'is-booted' : ''}`}>
      <a className="skip-link glass-pill" href="#main">
        {t.skip}
      </a>

      {!booted && <Preloader onDone={() => setBooted(true)} />}
      <Background atmosphere={atmosphere} />

      <Header atmosphere={atmosphere} onAtmosphere={setAtmosphere} onOpenOverview={openOverview} />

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
      <OverviewDialog
        open={overviewOpen}
        onClose={() => setOverviewOpen(false)}
        onOpenWork={setActiveWorkId}
      />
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
