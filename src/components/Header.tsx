import { useCallback, useEffect, useRef, useState, type MouseEvent } from 'react';
import { motion } from 'motion/react';
import { site, useI18n } from '../lib/i18n';
import { useScrollLock } from '../lib/hooks';
import { goToSection } from '../lib/navigation';
import type { Atmosphere } from '../types';
import { AtmosphereSwitch } from './AtmosphereSwitch';
import { CloseIcon, GridIcon, MenuIcon } from './Icons';
import { Logo, PrismMark } from './Logo';

interface HeaderProps {
  atmosphere: Atmosphere;
  onAtmosphere: (atmosphere: Atmosphere) => void;
  onOpenOverview: () => void;
}

export function Header({ atmosphere, onAtmosphere, onOpenOverview }: HeaderProps) {
  const { L, t, locale, toggleLocale } = useI18n();
  const [scrolled, setScrolled] = useState(false);
  const [active, setActive] = useState('home');
  const [menuOpen, setMenuOpen] = useState(false);
  const progressRef = useRef<HTMLSpanElement>(null);
  const menuRef = useRef<HTMLDialogElement>(null);

  useScrollLock(menuOpen);

  useEffect(() => {
    let raf = 0;
    const update = () => {
      raf = 0;
      const doc = document.documentElement;
      const max = doc.scrollHeight - window.innerHeight;
      const y = window.scrollY;
      const p = max > 0 ? Math.min(1, Math.max(0, y / max)) : 0;
      if (progressRef.current) progressRef.current.style.transform = `scaleX(${p})`;
      setScrolled(y > 34);
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, []);

  useEffect(() => {
    const sections = site.nav
      .map((item) => document.getElementById(item.id))
      .filter((el): el is HTMLElement => Boolean(el));
    if (!('IntersectionObserver' in window) || sections.length === 0) return;
    const spy = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) setActive(entry.target.id);
        });
      },
      { rootMargin: '-42% 0px -50% 0px', threshold: 0 },
    );
    sections.forEach((section) => spy.observe(section));
    return () => spy.disconnect();
  }, []);

  const closeMenu = useCallback(() => menuRef.current?.close(), []);

  const openMenu = () => {
    const dialog = menuRef.current;
    if (!dialog) return;
    if (!dialog.open) dialog.showModal();
    setMenuOpen(true);
  };

  const navTo = (id: string) => (event: MouseEvent<HTMLAnchorElement>) => {
    event.preventDefault();
    if (menuRef.current?.open) {
      menuRef.current.close();
      window.setTimeout(() => goToSection(id), 80);
    } else {
      goToSection(id);
    }
  };

  const openOverviewFromMenu = () => {
    menuRef.current?.close();
    window.setTimeout(onOpenOverview, 90);
  };

  return (
    <>
      <div className="scroll-progress" aria-hidden="true">
        <span ref={progressRef} />
      </div>

      <header className={`site-header ${scrolled ? 'is-scrolled' : ''}`}>
        <div className="nav-shell glass">
          <a href="#home" className="brand-link" onClick={navTo('home')} aria-label={`${site.brand.mark} — ${L(site.brand.name)}`}>
            <Logo />
          </a>

          <nav className="main-nav" aria-label={t.header.navLabel}>
            <ul>
              {site.nav.map((item) => {
                const isActive = active === item.id;
                return (
                  <li key={item.id}>
                    <a
                      href={`#${item.id}`}
                      className={`nav-link ${isActive ? 'is-active' : ''}`}
                      aria-current={isActive ? 'true' : undefined}
                      onClick={navTo(item.id)}
                    >
                      {isActive && (
                        <motion.span
                          layoutId="nav-pill"
                          className="nav-link__pill"
                          transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                        />
                      )}
                      <span className="nav-link__label">{L({ zh: item.zh, en: item.en })}</span>
                    </a>
                  </li>
                );
              })}
            </ul>
          </nav>

          <div className="nav-actions">
            <div className="nav-atmo">
              <AtmosphereSwitch atmosphere={atmosphere} onChange={onAtmosphere} />
            </div>
            <button
              type="button"
              className="glass-btn lang-btn"
              onClick={toggleLocale}
              aria-label={t.header.langToggle}
            >
              {t.header.langShort}
            </button>
            <button type="button" className="btn btn-primary btn--sm overview-btn" onClick={onOpenOverview}>
              <GridIcon size={15} />
              <span className="overview-btn__label">{t.header.overview}</span>
            </button>
            <button
              type="button"
              className="glass-btn menu-btn"
              onClick={openMenu}
              aria-label={t.header.openMenu}
              aria-haspopup="dialog"
            >
              <MenuIcon size={19} />
            </button>
          </div>
        </div>
      </header>

      <dialog
        ref={menuRef}
        className="menu-dialog"
        aria-labelledby="mobile-menu-title"
        onClose={() => setMenuOpen(false)}
      >
        <div className="menu-panel">
          <div className="menu-panel__top">
            <span className="logo">
              <PrismMark size={36} />
              <span className="logo__text">
                <span className="logo__word">PRISM</span>
                <span className="logo__sub">PORTFOLIO</span>
              </span>
            </span>
            <button type="button" className="glass-btn" onClick={closeMenu} aria-label={t.header.closeMenu}>
              <CloseIcon size={20} />
            </button>
          </div>

          <div className="menu-panel__heading">
            <h2 id="mobile-menu-title">{t.header.menuTitle}</h2>
            <p>{t.header.menuSub}</p>
          </div>

          <nav className="menu-nav" aria-label={t.header.menuTitle}>
            <ol>
              {site.nav.map((item, index) => (
                <li key={item.id} style={{ '--i': index } as React.CSSProperties}>
                  <a href={`#${item.id}`} onClick={navTo(item.id)} className={active === item.id ? 'is-active' : ''}>
                    <span className="menu-nav__index">{String(index + 1).padStart(2, '0')}</span>
                    <span className="menu-nav__label">{L({ zh: item.zh, en: item.en })}</span>
                    <i aria-hidden="true" />
                  </a>
                </li>
              ))}
            </ol>
          </nav>

          <div className="menu-panel__controls">
            <div>
              <span className="menu-label">{t.atmosphere.label}</span>
              <AtmosphereSwitch atmosphere={atmosphere} onChange={onAtmosphere} showLabels />
            </div>
            <div className="menu-panel__mini">
              <button type="button" className="glass-btn" onClick={toggleLocale} aria-label={t.header.langToggle}>
                {locale === 'zh' ? '中 / EN' : 'EN / 中'}
              </button>
              <button type="button" className="btn btn-primary btn--sm" onClick={openOverviewFromMenu}>
                <GridIcon size={15} />
                {t.header.overview}
              </button>
            </div>
          </div>

          <p className="menu-panel__email">{site.contact.email}</p>
        </div>
      </dialog>
    </>
  );
}
