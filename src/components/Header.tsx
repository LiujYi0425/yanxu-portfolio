import { useEffect, useRef, useState, type MouseEvent } from 'react';
import { motion } from 'motion/react';
import { site, useI18n } from '../lib/i18n';
import { goToSection } from '../lib/navigation';
import type { Mood } from '../types';
import { ArrowUpRight, CloseIcon, GridIcon, MenuIcon } from './Icons';
import { Logo } from './Logo';
import { MoodSwitch } from './MoodSwitch';

interface HeaderProps {
  mood: Mood;
  onMood: (mood: Mood) => void;
  onOpenOverview: () => void;
}

export function Header({ mood, onMood, onOpenOverview }: HeaderProps) {
  const { L, t, locale, toggleLocale } = useI18n();
  const [scrolled, setScrolled] = useState(false);
  const [active, setActive] = useState('home');
  const menuRef = useRef<HTMLDialogElement>(null);
  const barRef = useRef<HTMLElement>(null);

  useEffect(() => {
    let raf = 0;
    const onScroll = () => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        setScrolled(window.scrollY > 12);
        const max = document.documentElement.scrollHeight - window.innerHeight;
        const p = max > 0 ? Math.min(1, window.scrollY / max) : 0;
        if (barRef.current) barRef.current.style.transform = `scaleX(${p})`;
      });
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      cancelAnimationFrame(raf);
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
      { rootMargin: '-38% 0px -55% 0px', threshold: 0 },
    );
    sections.forEach((section) => spy.observe(section));
    return () => spy.disconnect();
  }, []);

  const openMenu = () => {
    const dialog = menuRef.current;
    if (dialog && !dialog.open) dialog.showModal();
  };

  const closeMenu = () => {
    const dialog = menuRef.current;
    if (dialog?.open) dialog.close();
  };

  const navTo = (id: string) => (event: MouseEvent<HTMLAnchorElement>) => {
    event.preventDefault();
    const dialog = menuRef.current;
    const wasOpen = Boolean(dialog?.open);
    if (dialog?.open) dialog.close();
    if (wasOpen) window.setTimeout(() => goToSection(id), 90);
    else goToSection(id);
  };

  const openOverview = () => {
    const dialog = menuRef.current;
    const wasOpen = Boolean(dialog?.open);
    if (dialog?.open) dialog.close();
    if (wasOpen) window.setTimeout(onOpenOverview, 90);
    else onOpenOverview();
  };

  return (
    <>
      <header className={`site-header ${scrolled ? 'is-scrolled' : ''}`}>
        <div className="container">
          <div className="nav-shell glass">
            <a href="#home" className="brand-link" onClick={navTo('home')} aria-label={`PRISM — ${t.accents.folio}`}>
              <Logo />
            </a>

            <nav className="nav-links" aria-label={t.header.navLabel}>
              {site.nav.slice(1).map((item) => {
                const isActive = active === item.id;
                return (
                  <a
                    key={item.id}
                    href={`#${item.id}`}
                    className={`nav-link ${isActive ? 'is-active' : ''}`}
                    aria-current={isActive ? 'location' : undefined}
                    onClick={navTo(item.id)}
                  >
                    {isActive && (
                      <motion.span
                        className="nav-pill"
                        layoutId="nav-pill"
                        transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                      />
                    )}
                    <span className="nav-link__label">{L({ zh: item.zh, en: item.en })}</span>
                  </a>
                );
              })}
            </nav>

            <div className="nav-tools">
              <MoodSwitch mood={mood} onChange={onMood} />
              <button type="button" className="icon-btn lang-btn" onClick={toggleLocale} aria-label={t.header.langToggle}>
                {locale === 'en' ? '中' : 'EN'}
              </button>
              <button type="button" className="btn btn-primary btn--sm overview-btn" onClick={onOpenOverview}>
                <GridIcon size={15} />
                <span>{t.header.overview}</span>
              </button>
              <button type="button" className="icon-btn menu-btn" onClick={openMenu} aria-label={t.header.openMenu}>
                <MenuIcon size={19} />
              </button>
            </div>
          </div>
          <span className="scroll-progress" aria-hidden="true">
            <i ref={barRef} />
          </span>
        </div>
      </header>

      <dialog
        ref={menuRef}
        className="mobile-menu drawer"
        aria-label={t.header.menuTitle}
        onClick={(event) => {
          if (event.target === menuRef.current) closeMenu();
        }}
      >
        <div className="drawer-panel glass-strong mobile-menu__panel">
          <div className="mobile-menu__head">
            <Logo />
            <button type="button" className="icon-btn" onClick={closeMenu} aria-label={t.header.closeMenu}>
              <CloseIcon size={20} />
            </button>
          </div>
          <p className="eyebrow">
            <i className="eyebrow__dot" aria-hidden="true" />
            {t.header.menuTitle} · {t.header.menuSub}
            <span className="glyph-tag" lang="zh-Hans" aria-hidden="true">{t.accents.folio}</span>
          </p>
          <nav className="mobile-menu__list" aria-label={t.header.navLabel}>
            {site.nav.map((item, index) => (
              <a
                key={item.id}
                href={`#${item.id}`}
                onClick={navTo(item.id)}
                className={`mm-link accent-a${(index % 7) + 1} ${active === item.id ? 'is-active' : ''}`}
              >
                <span className="mm-link__index">{String(index + 1).padStart(2, '0')}</span>
                <span>{L({ zh: item.zh, en: item.en })}</span>
                <ArrowUpRight size={17} />
              </a>
            ))}
          </nav>
          <div className="mobile-menu__foot">
            <p className="mini-label">{t.mood.label}</p>
            <MoodSwitch mood={mood} onChange={onMood} showLabels />
            <button type="button" className="btn btn-primary btn--md" onClick={openOverview}>
              <GridIcon size={16} />
              <span>{t.header.overview}</span>
              <ArrowUpRight size={15} />
            </button>
          </div>
        </div>
      </dialog>
    </>
  );
}
