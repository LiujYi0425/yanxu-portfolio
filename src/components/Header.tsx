import { useCallback, useEffect, useRef, useState, type MouseEvent } from 'react';
import { site, useI18n } from '../lib/i18n';
import { useScrollLock } from '../lib/hooks';
import { Logo, SealMark } from './Logo';
import { ArrowUpRight, CloseIcon, MoonIcon, SunIcon } from './Icons';

interface HeaderProps {
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
}

export function Header({ theme, onToggleTheme }: HeaderProps) {
  const { L, t, locale, toggleLocale } = useI18n();
  const [condensed, setCondensed] = useState(false);
  const [active, setActive] = useState('cover');
  const [menuOpen, setMenuOpen] = useState(false);
  const progressRef = useRef<HTMLSpanElement>(null);
  const menuRef = useRef<HTMLDialogElement>(null);

  useScrollLock(menuOpen);

  /* Scroll progress + condensed header */
  useEffect(() => {
    let raf = 0;
    const update = () => {
      raf = 0;
      const doc = document.documentElement;
      const max = doc.scrollHeight - window.innerHeight;
      const y = window.scrollY;
      const p = max > 0 ? Math.min(1, Math.max(0, y / max)) : 0;
      if (progressRef.current) progressRef.current.style.transform = `scaleX(${p})`;
      setCondensed(y > 42);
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

  /* Scroll spy */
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
      { rootMargin: '-44% 0px -52% 0px', threshold: 0 },
    );
    sections.forEach((section) => spy.observe(section));
    return () => spy.disconnect();
  }, []);

  const openMenu = () => {
    const dialog = menuRef.current;
    if (!dialog) return;
    if (!dialog.open) dialog.showModal();
    setMenuOpen(true);
  };

  const closeMenu = useCallback(() => {
    menuRef.current?.close();
  }, []);

  const handleMenuNav = (event: MouseEvent<HTMLAnchorElement>, id: string) => {
    event.preventDefault();
    menuRef.current?.close();
    window.setTimeout(() => {
      const target = document.getElementById(id);
      if (!target) return;
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      target.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
      history.replaceState(null, '', `#${id}`);
    }, 70);
  };

  return (
    <>
      <div className="scroll-progress" aria-hidden="true">
        <span ref={progressRef} />
      </div>

      <header className={`site-header ${condensed ? 'is-condensed' : ''}`}>
        <div className="masthead">
          <p>{L(site.brand.issue)}</p>
          <p className="masthead-center">{L(site.brand.role)}</p>
          <p>
            {L(site.brand.location)} · {site.brand.timezone}
          </p>
        </div>

        <div className="nav-bar container">
          <a href="#cover" className="brand-link" aria-label={`${L(site.brand.name)} — ${L(site.brand.role)}`}>
            <Logo />
          </a>

          <nav className="primary-nav" aria-label={t.header.primaryNav}>
            <ul>
              {site.nav.map((item) => (
                <li key={item.id}>
                  <a
                    href={`#${item.id}`}
                    className={`nav-link c-${item.color} ${active === item.id ? 'is-active' : ''}`}
                    aria-current={active === item.id ? 'true' : undefined}
                  >
                    <span className="nav-num">{item.num}</span>
                    <span className="nav-label">{L({ zh: item.zh, en: item.en })}</span>
                  </a>
                </li>
              ))}
            </ul>
          </nav>

          <div className="nav-actions">
            <button
              type="button"
              className="lang-toggle"
              onClick={toggleLocale}
              aria-label={t.header.langToggle}
            >
              <span className="lang-toggle-track" aria-hidden="true">
                <span className={`lang-option ${locale === 'zh' ? 'is-on' : ''}`}>中</span>
                <span className={`lang-option ${locale === 'en' ? 'is-on' : ''}`}>EN</span>
              </span>
            </button>

            <button
              type="button"
              className="icon-btn theme-toggle"
              onClick={onToggleTheme}
              aria-label={theme === 'light' ? t.header.toDark : t.header.toLight}
              title={theme === 'light' ? t.header.toDark : t.header.toLight}
            >
              {theme === 'light' ? <MoonIcon size={19} /> : <SunIcon size={19} />}
            </button>

            <a href="#contact" className="btn btn--ink btn--sm header-cta">
              <span>{t.header.contact}</span>
              <ArrowUpRight size={14} />
            </a>

            <button
              type="button"
              className="menu-btn"
              onClick={openMenu}
              aria-label={t.header.openMenu}
              aria-haspopup="dialog"
            >
              <span className="menu-lines" aria-hidden="true">
                <i />
                <i />
              </span>
              <span>{locale === 'zh' ? '目录' : 'Index'}</span>
            </button>
          </div>
        </div>
      </header>

      <dialog
        ref={menuRef}
        className="menu-dialog"
        aria-labelledby="menu-title"
        onClose={() => setMenuOpen(false)}
      >
        <div className="menu-inner">
          <div className="menu-top">
            <span className="brand-lockup">
              <SealMark size={38} />
              <span className="brand-word">
                <strong>{L(site.brand.name)}</strong>
                <small>YANXU · ATELIER</small>
              </span>
            </span>
            <button
              type="button"
              className="icon-btn menu-close"
              onClick={closeMenu}
              aria-label={t.header.closeMenu}
            >
              <CloseIcon size={22} />
            </button>
          </div>

          <div className="menu-heading">
            <h2 id="menu-title">{t.header.menuTitle}</h2>
            <p>{t.header.menuSub}</p>
          </div>

          <nav className="menu-nav" aria-label={t.header.menuTitle}>
            <ol>
              {site.nav.map((item, index) => (
                <li key={item.id} className={`c-${item.color}`}>
                  <a href={`#${item.id}`} onClick={(event) => handleMenuNav(event, item.id)}>
                    <span className="menu-num">{item.num}</span>
                    <span className="menu-name">{L({ zh: item.zh, en: item.en })}</span>
                    <span className="menu-dot" aria-hidden="true" />
                    <span className="menu-arrow" aria-hidden="true">
                      <ArrowUpRight size={22} />
                    </span>
                    <span className="menu-bar" style={{ transitionDelay: `${index * 45}ms` }} aria-hidden="true" />
                  </a>
                </li>
              ))}
            </ol>
          </nav>

          <div className="menu-foot">
            <p>{site.brand.coordinates}</p>
            <a href={`mailto:${site.contact.email}`}>{site.contact.email}</a>
          </div>
        </div>
      </dialog>
    </>
  );
}
