import { useState, type MouseEvent } from 'react';
import { site, useI18n } from '../lib/i18n';
import { prefersReducedMotion } from '../lib/hooks';
import { toast } from '../lib/toast';
import { track } from '../lib/analytics';
import { ArrowUp, ArrowUpRight } from './Icons';
import { SealMark } from './Logo';
import { PrivacyDialog } from './PrivacyDialog';

export function Footer() {
  const { L, t, locale } = useI18n();
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const year = new Date().getFullYear();

  const backToTop = () => {
    window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
    history.replaceState(null, '', '#cover');
  };

  const handleSocial = (event: MouseEvent<HTMLAnchorElement>, placeholder?: boolean) => {
    if (placeholder) {
      event.preventDefault();
      toast(t.toast.placeholder, 'warn');
      return;
    }
    track('social_click', { from: 'footer' });
  };

  return (
    <footer className="site-footer">
      <div className="container">
        <div className="footer-top">
          <div className="footer-brand">
            <span className="brand-lockup">
              <SealMark size={46} />
              <span className="brand-word">
                <strong>{L(site.brand.name)}</strong>
                <small>{site.brand.roman} · ATELIER</small>
              </span>
            </span>
            <p className="footer-statement">{L(site.footer.statement)}</p>
            <p className="footer-issue">
              {L(site.brand.issue)} <span aria-hidden="true">·</span> {L(site.brand.location)}
            </p>
          </div>

          <nav className="footer-col" aria-label={t.footer.chapters}>
            <h3>
              {t.footer.chapters}
              <em>INDEX</em>
            </h3>
            <ul className="footer-index">
              {site.nav.map((item) => (
                <li key={item.id} className={`c-${item.color}`}>
                  <a href={`#${item.id}`}>
                    <span className="footer-idx-num">{item.num}</span>
                    <span>{L({ zh: item.zh, en: item.en })}</span>
                  </a>
                </li>
              ))}
            </ul>
          </nav>

          <div className="footer-col footer-contact">
            <h3>
              {t.footer.elsewhere}
              <em>ELSEWHERE</em>
            </h3>
            <ul>
              <li>
                <a href={`mailto:${site.contact.email}`} className="footer-email">
                  {site.contact.email}
                  <ArrowUpRight size={15} />
                </a>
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
                    <ArrowUpRight size={15} />
                  </a>
                </li>
              ))}
            </ul>
            <button type="button" className="link-btn footer-privacy" onClick={() => setPrivacyOpen(true)}>
              {t.footer.privacy}
            </button>
          </div>
        </div>

        <div className="footer-palette">
          <div className="palette-head">
            <span className="palette-title">
              {t.footer.paletteTitle}
              <em>{t.footer.paletteEn}</em>
            </span>
            <span className="palette-note">{L(site.footer.paletteNote)}</span>
          </div>
          <ul className="palette-row">
            {site.footer.palette.map((color) => (
              <li key={color.hex}>
                <span className="palette-chip" style={{ background: color.hex }} aria-hidden="true" />
                <span className="palette-name">{locale === 'zh' ? color.zh : color.en}</span>
                <code>{color.hex}</code>
              </li>
            ))}
          </ul>
        </div>

        <div className="footer-bottom">
          <p>
            © {year} {L(site.brand.name)} {site.brand.roman}. {t.footer.rights}
          </p>
          <p className="footer-colophon">{L(site.footer.colophon)}</p>
          <p className="footer-fonts">{site.footer.fonts}</p>
          <button type="button" className="to-top" onClick={backToTop} aria-label={t.footer.backToTop}>
            <ArrowUp size={18} />
            <span>{t.footer.backToTop}</span>
          </button>
        </div>
        <p className="footer-demo">{t.footer.demo}</p>
      </div>

      <div className="footer-wordmark" aria-hidden="true">
        <span>YANXU</span>
        <span>砚序</span>
      </div>

      <PrivacyDialog open={privacyOpen} onClose={() => setPrivacyOpen(false)} />
    </footer>
  );
}
