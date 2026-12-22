import { useEffect, useState, type CSSProperties, type PointerEvent } from 'react';
import { motion } from 'motion/react';
import NumberFlow from '@number-flow/react';
import { site, useI18n } from '../lib/i18n';
import { worksData } from '../lib/content';
import { usePrefersReducedMotion } from '../lib/hooks';
import { goToSection } from '../lib/navigation';
import { assetUrl } from '../lib/asset';
import { ArrowDown, ArrowRight, FlagIcon, GridIcon, LayersIcon, SparkleIcon, TrophyIcon } from './Icons';
import { Ticker } from './Ticker';
import assetsJson from '../content/assets.json';
import achievementsJson from '../content/achievements.json';
import type { AchievementsData, AssetsData } from '../types';

const achievements = achievementsJson as unknown as AchievementsData;
const assets = assetsJson as unknown as AssetsData;

interface HeroProps {
  onOpenOverview: () => void;
  onOpenWork: (id: string) => void;
}

const STACK = [
  { x: 0, y: 0, rotate: 0, scale: 1, opacity: 1 },
  { x: 46, y: -12, rotate: 4.5, scale: 0.9, opacity: 0.7 },
  { x: -48, y: 16, rotate: -4.5, scale: 0.85, opacity: 0.5 },
];

export function Hero({ onOpenOverview, onOpenWork }: HeroProps) {
  const { L, t, locale } = useI18n();
  const reduced = usePrefersReducedMotion();
  const deckWorks = worksData.items.slice(0, 3);
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  const numbersLocale = locale === 'zh' ? 'zh-CN' : 'en-US';

  useEffect(() => {
    if (reduced || paused || deckWorks.length < 2) return;
    const timer = window.setInterval(
      () => setActive((index) => (index + 1) % deckWorks.length),
      4200,
    );
    return () => window.clearInterval(timer);
  }, [reduced, paused, deckWorks.length]);

  const onStageMove = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== 'mouse' || reduced) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const px = (event.clientX - rect.left) / rect.width;
    const py = (event.clientY - rect.top) / rect.height;
    const el = event.currentTarget;
    el.style.setProperty('--rx', `${((0.5 - py) * 10).toFixed(2)}deg`);
    el.style.setProperty('--ry', `${((px - 0.5) * 12).toFixed(2)}deg`);
    el.style.setProperty('--mx', `${(px * 100).toFixed(2)}%`);
    el.style.setProperty('--my', `${(py * 100).toFixed(2)}%`);
  };

  const resetStage = (event: PointerEvent<HTMLDivElement>) => {
    setPaused(false);
    const el = event.currentTarget;
    el.style.setProperty('--rx', '0deg');
    el.style.setProperty('--ry', '0deg');
  };

  const assetCount = assets.categories.reduce((sum, c) => sum + c.items.length, 0);
  const stats = [
    { id: 'work', value: worksData.items.length, label: t.hero.statWorks, accent: 'a1', icon: <LayersIcon size={19} /> },
    { id: 'honors', value: achievements.items.length + 1, label: t.hero.statHonors, accent: 'a2', icon: <TrophyIcon size={19} /> },
    { id: 'about', value: site.about.skills.length, label: t.hero.statSkills, accent: 'a3', icon: <SparkleIcon size={19} /> },
    { id: 'vault', value: assetCount, label: t.hero.statAssets, accent: 'a4', icon: <FlagIcon size={19} /> },
  ];

  return (
    <section id="home" className="hero" aria-labelledby="hero-title">
      <div className="container hero__grid">
        <div className="hero__copy">
          <p className="hero__kicker glass-pill">
            <i className="pulse-dot" aria-hidden="true" />
            <span>{L(site.hero.kicker)}</span>
          </p>

          <h1 id="hero-title" className="hero__title">
            <span className="line-mask">
              <span className="line-inner hero__name" style={{ '--d': '.12s' } as CSSProperties}>
                {L(site.hero.titleName)}
              </span>
            </span>
            <span className="line-mask">
              <span className="line-inner hero__tagline" style={{ '--d': '.26s' } as CSSProperties}>
                {L(site.hero.titleTagline)}
              </span>
            </span>
          </h1>

          <p className="hero__lead" style={{ '--d': '.4s' } as CSSProperties}>
            {L(site.hero.lead)}
          </p>

          <div className="hero__actions" style={{ '--d': '.52s' } as CSSProperties}>
            <button type="button" className="btn btn-primary btn--lg" onClick={() => goToSection('work')}>
              <span>{L(site.hero.primaryCta)}</span>
              <ArrowRight size={18} />
            </button>
            <button type="button" className="btn btn-glass btn--lg" onClick={onOpenOverview}>
              <GridIcon size={17} />
              <span>{L(site.hero.overviewCta)}</span>
            </button>
          </div>

          <a
            href="#work"
            className="hero__scroll"
            style={{ '--d': '.64s' } as CSSProperties}
            onClick={(event) => {
              event.preventDefault();
              goToSection('work');
            }}
          >
            <span className="hero__scroll-icon" aria-hidden="true">
              <ArrowDown size={15} />
            </span>
            <span>{t.hero.scroll}</span>
          </a>
        </div>

        <div
          className="hero__stage"
          style={{ '--d': '.3s' } as CSSProperties}
          onPointerMove={onStageMove}
          onPointerEnter={() => setPaused(true)}
          onPointerLeave={resetStage}
          onFocusCapture={() => setPaused(true)}
          onBlurCapture={() => setPaused(false)}
        >
          <div className="hero__stage-glow" aria-hidden="true" />

          <div
            className="deck"
            role="group"
            aria-roledescription="carousel"
            aria-label={t.hero.figureLabel}
          >
            {deckWorks.map((work, index) => {
              const offset = (index - active + deckWorks.length) % deckWorks.length;
              const transform = STACK[offset] ?? STACK[STACK.length - 1];
              const isFront = offset === 0;
              return (
                <motion.button
                  key={work.id}
                  type="button"
                  tabIndex={isFront ? 0 : -1}
                  className={`deck-card glass accent-${work.accent} ${isFront ? 'is-front' : ''}`}
                  style={{ zIndex: 4 - offset }}
                  initial={false}
                  animate={transform}
                  transition={{ type: 'spring', stiffness: 240, damping: 26 }}
                  onClick={() => {
                    if (isFront) onOpenWork(work.id);
                    else setActive(index);
                  }}
                  aria-label={isFront ? `${t.hero.openWork}: ${L(work.title)}` : L(work.title)}
                >
                  <span className="deck-card__cover">
                    <img
                      src={assetUrl(work.cover)}
                      alt={L(work.coverAlt)}
                      width={1200}
                      height={900}
                      draggable={false}
                    />
                    <span className="deck-card__index" aria-hidden="true">
                      {work.index}
                    </span>
                    <span className="deck-card__year">{work.year}</span>
                  </span>
                  <span className="deck-card__body">
                    <strong>{L(work.title)}</strong>
                    <small>{L(work.subtitle)}</small>
                  </span>
                  {isFront && (
                    <span className="deck-card__cta" aria-hidden="true">
                      {t.hero.openWork}
                      <ArrowRight size={14} />
                    </span>
                  )}
                </motion.button>
              );
            })}
          </div>

          <div className="deck-dots" role="group" aria-label={t.hero.dotsLabel}>
            {deckWorks.map((work, index) => (
              <button
                key={work.id}
                type="button"
                className={`deck-dot ${index === active ? 'is-on' : ''}`}
                aria-pressed={index === active}
                aria-label={L(work.title)}
                onClick={() => setActive(index)}
              />
            ))}
          </div>

          <div className="hero__status glass-pill">
            <i className="pulse-dot" aria-hidden="true" />
            <span>{L(site.hero.statusChip)}</span>
          </div>

          <ul className="hero__tags" aria-hidden="true">
            {site.hero.floatingTags.map((tag, index) => (
              <li key={tag.zh} className={`hero__tag hero__tag--${index + 1} glass accent-a${index + 1}`}>
                {L(tag)}
              </li>
            ))}
          </ul>

          <p className="hero__hint">{L(site.hero.deckHint)}</p>
        </div>
      </div>

      <div className="container hero__stats-wrap">
        <div className="hero__stats" role="group" aria-label={t.hero.statsLabel}>
          {stats.map((stat) => (
            <button
              key={stat.id}
              type="button"
              className={`stat-card glass accent-${stat.accent}`}
              onClick={() => goToSection(stat.id)}
            >
              <span className="stat-card__icon" aria-hidden="true">
                {stat.icon}
              </span>
              <span className="stat-card__value">
                <NumberFlow value={stat.value} locales={numbersLocale} />
              </span>
              <span className="stat-card__label">{stat.label}</span>
              <span className="stat-card__arrow" aria-hidden="true">
                <ArrowRight size={15} />
              </span>
            </button>
          ))}
        </div>
      </div>

      <Ticker />
    </section>
  );
}
