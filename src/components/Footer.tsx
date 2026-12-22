import type { MouseEvent } from 'react';
import { site, useI18n } from '../lib/i18n';
import { goToSection, goToTop } from '../lib/navigation';
import { toast } from '../lib/toast';
import { ArrowUp, ArrowUpRight, ShieldIcon } from './Icons';
import { PrismMark } from './Logo';

const CREDITS = [
  { name: 'Paper Shaders · GrainGradient', license: 'Apache-2.0', url: 'https://github.com/paper-design/shaders' },
  { name: 'Motion', license: 'MIT', url: 'https://github.com/motiondivision/motion' },
  { name: 'Magic UI · ripple / beam ideas (adapted)', license: 'MIT', url: 'https://github.com/magicuidesign/magicui' },
  { name: 'Lenis smooth scroll', license: 'MIT', url: 'https://github.com/darkroomengineering/lenis' },
  { name: 'Number Flow', license: 'MIT', url: 'https://github.com/barvian/number-flow' },
  { name: 'canvas-confetti', license: 'ISC', url: 'https://github.com/catdad/canvas-confetti' },
  { name: 'Instrument Serif · Manrope · DM Mono · Noto', license: 'SIL OFL 1.1', url: 'https://fonts.google.com' },
];

export function Footer({ onOpenPrivacy }: { onOpenPrivacy: () => void }) {
  const { L, t, locale } = useI18n();
  const year = new Date().getFullYear();

  const handleSocial = (event: MouseEvent<HTMLAnchorElement>, placeholder?: boolean) => {
    if (placeholder) {
      event.preventDefault();
      toast(t.toast.placeholder, 'warn');
    }
  };

  return (
    <footer className="site-footer">
      <div className="container">
        <div className="footer-panel glass">
          <div className="footer__grid">
            <div className="footer__brand">
              <span className="logo">
                <PrismMark size={44} />
                <span className="logo__text">
                  <span className="logo__word">PRISM</span>
                  <span className="logo__sub">PORTFOLIO <i lang="zh-Hans">{t.accents.footer}</i></span>
                </span>
              </span>
              <p className="footer__statement">{L(site.footer.statement)}</p>
              <p className="footer__colophon">{L(site.footer.colophon)}</p>
              <p className="footer__note">{t.footer.templateNote}</p>
            </div>

            <nav className="footer__col" aria-label={t.footer.nav}>
              <h3>{t.footer.nav}</h3>
              <ul>
                {site.nav.map((item) => (
                  <li key={item.id}>
                    <a
                      href={`#${item.id}`}
                      onClick={(event) => {
                        event.preventDefault();
                        goToSection(item.id);
                      }}
                    >
                      {L({ zh: item.zh, en: item.en })}
                    </a>
                  </li>
                ))}
              </ul>
            </nav>

            <div className="footer__col">
              <h3>{t.footer.connect}</h3>
              <ul>
                <li>
                  <a className="footer__email" href={`mailto:${site.contact.email}`}>{site.contact.email}</a>
                </li>
                {site.contact.socials.map((social) => (
                  <li key={social.url}>
                    <a
                      href={social.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(event) => handleSocial(event, social.placeholder)}
                    >
                      {L(social.label)}
                      <ArrowUpRight size={14} />
                    </a>
                  </li>
                ))}
              </ul>
              <button type="button" className="link-btn footer__privacy" onClick={onOpenPrivacy}>
                <ShieldIcon size={14} />
                <span>{t.footer.cookieSettings}</span>
              </button>
            </div>

            <div className="footer__col footer__credits">
              <h3>{t.footer.creditsTitle}</h3>
              <p>{t.footer.creditsNote}</p>
              <ul>
                {CREDITS.map((credit) => (
                  <li key={credit.name}>
                    <a href={credit.url} target="_blank" rel="noopener noreferrer">
                      <span>{credit.name}</span>
                      <small>{credit.license}</small>
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="footer__bottom">
            <p>© {year} PRISM · {L(site.brand.name)} · {t.footer.rights}</p>
            <p className="footer__lang">{locale === 'zh' ? '中文界面' : 'English UI'} · Matte paper · CSS glass</p>
            <button type="button" className="glass-pill footer__top" onClick={goToTop}>
              <ArrowUp size={15} />
              <span>{t.footer.backToTop}</span>
            </button>
          </div>
        </div>
        <div className="footer__wordmark" aria-hidden="true">PRISM</div>
      </div>
    </footer>
  );
}
