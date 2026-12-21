import type { CSSProperties } from 'react';
import { site, useI18n } from '../lib/i18n';
import { InkField } from './InkField';
import { SealMark } from './Logo';
import { ArrowRight } from './Icons';

export function Hero({ theme }: { theme: 'light' | 'dark' }) {
  const { L, t, locale } = useI18n();

  return (
    <section id="cover" className="hero" aria-labelledby="hero-title">
      <div className="hero-rules" aria-hidden="true">
        {Array.from({ length: 7 }, (_, i) => (
          <i key={i} />
        ))}
      </div>
      <span className="hero-ghost" aria-hidden="true">
        序
      </span>

      <div className="hero-inner container">
        <div className="hero-copy">
          <p className="hero-kicker">
            <span className="pulse-dot" aria-hidden="true" />
            <span>{L(site.brand.issue)}</span>
            <span className="sep" aria-hidden="true">/</span>
            <span className="hero-kicker-role">{L(site.hero.kicker)}</span>
          </p>

          <h1 id="hero-title" className={`hero-title ${locale === 'en' ? 'hero-title--en' : ''}`}>
            {site.hero.title.map((line, index) => (
              <span
                key={index}
                className={`hero-line ${line.accent ? 'is-accent' : ''}`}
                style={{ '--line-delay': `${0.12 + index * 0.13}s` } as CSSProperties}
              >
                <span className="hero-line-inner">
                  {locale === 'zh' ? line.zh : line.en}
                  {line.accent && (
                    <svg
                      className="hero-underline"
                      viewBox="0 0 420 24"
                      preserveAspectRatio="none"
                      aria-hidden="true"
                    >
                      <path
                        d="M5 16C96 5 214 23 415 9"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="5"
                        strokeLinecap="round"
                      />
                    </svg>
                  )}
                </span>
              </span>
            ))}
          </h1>

          <p className="hero-lead">{L(site.hero.lead)}</p>

          <div className="hero-actions">
            <a href="#works" className="btn btn--ink btn--lg btn-inkwash">
              <span className="btn-label">{t.hero.ctaWorks}</span>
              <ArrowRight size={18} />
            </a>
            <a href="#preface" className="btn btn--line btn--lg btn-outline">
              <span className="btn-label">{t.hero.ctaAbout}</span>
              <span className="btn-orbit" aria-hidden="true">
                <i />
              </span>
            </a>
          </div>
        </div>

        <div className="hero-figure">
          <div className="moon-wrap">
            <svg className="moon-orbit" viewBox="0 0 520 520" aria-hidden="true">
              <defs>
                <path
                  id="orbit-path"
                  d="M260,260 m-244,0 a244,244 0 1,1 488,0 a244,244 0 1,1 -488,0"
                />
              </defs>
              <circle cx="260" cy="260" r="250" className="moon-orbit-line" />
              <text className="moon-orbit-text">
                <textPath href="#orbit-path" startOffset="0">
                  {`${t.hero.orbitText}${t.hero.orbitText}`}
                </textPath>
              </text>
            </svg>

            <div className="moon-window">
              <InkField theme={theme} />
              <span className="moon-vignette" aria-hidden="true" />
            </div>

            <div className="moon-seal" aria-hidden="true">
              <SealMark size={78} />
            </div>

            <ul className="hero-chips" aria-label={t.hero.chipsLabel}>
              {site.hero.chips.map((chip, index) => (
                <li
                  key={chip.hex}
                  className={`pigment-chip pigment-chip--${index + 1}`}
                  style={{ '--chip': chip.hex } as CSSProperties}
                >
                  <i aria-hidden="true" />
                  <span>{locale === 'zh' ? chip.zh : chip.en}</span>
                  <code>{chip.hex}</code>
                </li>
              ))}
            </ul>
          </div>

          <p className="moon-caption">
            <span>{t.hero.figLabel}</span>
            <span className="caption-rule" aria-hidden="true" />
            {L(site.hero.moonCaption)}
          </p>
        </div>
      </div>

      <div className="hero-foot container">
        <dl className="hero-stats" aria-label={t.hero.statsLabel}>
          {site.hero.stats.map((stat) => (
            <div key={stat.value + L(stat.label)} className="hero-stat">
              <dt>
                <span className="stat-label">{L(stat.label)}</span>
              </dt>
              <dd>
                <span className="stat-value">{stat.value}</span>
                <small>{L(stat.unit)}</small>
              </dd>
            </div>
          ))}
        </dl>

        <a href="#preface" className="scroll-cue" aria-label={t.hero.scroll}>
          <span className="scroll-cue-label">{t.hero.scroll}</span>
          <span className="scroll-cue-line" aria-hidden="true">
            <i />
          </span>
        </a>

        <p className="hero-coords">
          <span>{L(site.brand.location)}</span>
          <span>{site.brand.coordinates}</span>
        </p>
      </div>
    </section>
  );
}
