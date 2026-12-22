import { useMemo, useState, type PointerEvent } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { worksData } from '../lib/content';
import { useI18n } from '../lib/i18n';
import { assetUrl } from '../lib/asset';
import { usePrefersReducedMotion } from '../lib/hooks';
import { useWorkLink } from '../lib/workLink';
import { track } from '../lib/analytics';
import { applyPointer, burstFromEvent, resetPointer, type RippleBurstState } from '../lib/pointer';
import type { Work } from '../types';
import { ArrowRight } from './Icons';
import { RippleBurst } from './RippleBurst';
import { SectionHeading } from './SectionHeading';

interface WorksProps {
  onOpenWork: (id: string) => void;
}

function WorkCard({
  work,
  categoryLabel,
  onOpen,
}: {
  work: Work;
  categoryLabel: string;
  onOpen: (id: string) => void;
}) {
  const { L, t } = useI18n();
  const handleLink = useWorkLink();
  const reduced = usePrefersReducedMotion();
  const [ripple, setRipple] = useState<RippleBurstState | null>(null);
  const direct = work.links[0];

  const onMove = (event: PointerEvent<HTMLElement>) => {
    if (reduced) return;
    applyPointer(event.currentTarget, event, 12);
  };
  const onLeave = (event: PointerEvent<HTMLElement>) => resetPointer(event.currentTarget);
  const onDown = (event: PointerEvent<HTMLElement>) => {
    if (work.effect === 'ripple') setRipple(burstFromEvent(event));
  };

  return (
    <article
      className={`work-card glass accent-${work.accent}`}
      data-effect={work.effect}
      data-work-id={work.id}
      onPointerMove={onMove}
      onPointerLeave={onLeave}
      onPointerDown={onDown}
      onPointerUp={() => window.setTimeout(() => setRipple(null), 950)}
    >
      <div className="work-card__media">
        <img
          src={assetUrl(work.cover)}
          alt={L(work.coverAlt)}
          width={1200}
          height={900}
          loading="lazy"
          decoding="async"
          draggable={false}
        />
        <span className="work-card__wash" aria-hidden="true" />
        <span className="work-card__bloom" aria-hidden="true" />
        <RippleBurst burst={ripple} />
        <span className="work-card__badges">
          <span className="pill pill--glass">{categoryLabel}</span>
          <span className="pill pill--glass">{work.year}</span>
        </span>
        <span className="work-card__index" aria-hidden="true">{work.index}</span>
        <span className="work-card__effect-tag" aria-hidden="true">{work.effect}</span>
      </div>

      <div className="work-card__body">
        <div className="work-card__heading">
          <h3>{L(work.title)}</h3>
          <p>{L(work.subtitle)}</p>
        </div>
        <p className="work-card__summary">{L(work.summary)}</p>
        <div className="work-card__foot">
          <ul className="tag-row" aria-label={t.works.tags}>
            {work.tags.map((tag) => <li key={tag}>{tag}</li>)}
          </ul>
          <span className="work-card__more" aria-hidden="true">
            {t.works.cardOpen}
            <ArrowRight size={14} />
          </span>
        </div>
      </div>

      <button
        type="button"
        className="work-card__open"
        onClick={() => onOpen(work.id)}
        aria-label={`${t.works.cardOpen}: ${L(work.title)}`}
      />

      {direct && direct.url && (
        <a
          className="work-card__direct glass-pill"
          href={direct.url}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(event) => handleLink(event, direct, work.id)}
        >
          <span>{t.works.direct}</span>
          <ArrowRight size={13} />
        </a>
      )}
    </article>
  );
}

export function Works({ onOpenWork }: WorksProps) {
  const { L, t } = useI18n();
  const [filter, setFilter] = useState('all');
  const all = worksData.items;
  const visible = filter === 'all' ? all : all.filter((work) => work.category === filter);
  const counts = useMemo(() => {
    const map: Record<string, number> = { all: all.length };
    worksData.categories.forEach((category) => {
      if (category.id !== 'all') map[category.id] = all.filter((work) => work.category === category.id).length;
    });
    return map;
  }, [all]);

  const categoryLabel = (id: string) => {
    const found = worksData.categories.find((category) => category.id === id);
    return found ? (found.id === 'all' ? 'All' : L({ zh: found.zh, en: found.en })) : id;
  };

  const pickFilter = (next: string) => {
    if (next === filter) return;
    setFilter(next);
    track('works_filter', { category: next });
  };

  return (
    <section id="work" className="section works" aria-labelledby="work-title">
      <div className="container">
        <SectionHeading
          id="work"
          eyebrow={t.works.eyebrow}
          zh={t.accents.work}
          title={t.works.title}
          lead={L(worksData.intro)}
          aside={
            <span className="count-pill glass-pill" aria-live="polite">
              <strong>{String(visible.length).padStart(2, '0')}</strong> / {String(all.length).padStart(2, '0')} {t.works.countUnit}
            </span>
          }
        />

        <div className="filter-bar glass">
          <div className="filter-chips" role="group" aria-label={t.works.filterLabel}>
            {worksData.categories.map((category, index) => {
              const pressed = filter === category.id;
              return (
                <button
                  key={category.id}
                  type="button"
                  className={`filter-chip accent-a${(index % 7) + 1} ${pressed ? 'is-active' : ''}`}
                  aria-pressed={pressed}
                  onClick={() => pickFilter(category.id)}
                >
                  {pressed && (
                    <motion.span className="filter-chip__bg" layoutId="filter-pill" transition={{ type: 'spring', stiffness: 420, damping: 36 }} />
                  )}
                  <span className="filter-chip__label">{categoryLabel(category.id)}</span>
                  <span className="filter-chip__count">{String(counts[category.id] ?? 0).padStart(2, '0')}</span>
                </button>
              );
            })}
          </div>
          <p className="filter-count" aria-live="polite">
            {t.works.showing} {String(visible.length).padStart(2, '0')} / {String(all.length).padStart(2, '0')}
          </p>
        </div>

        {visible.length > 0 ? (
          <motion.div layout className={`works-grid ${visible.length === 1 ? 'works-grid--solo' : ''}`}>
            <AnimatePresence mode="popLayout" initial={false}>
              {visible.map((work) => (
                <motion.div
                  layout
                  key={work.id}
                  className={`works-cell works-cell--${work.span}`}
                  initial={{ opacity: 0, scale: 0.96 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.94 }}
                  transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
                >
                  <WorkCard work={work} categoryLabel={categoryLabel(work.category)} onOpen={onOpenWork} />
                </motion.div>
              ))}
            </AnimatePresence>
          </motion.div>
        ) : (
          <div className="works-empty glass">
            <p>{t.works.empty}</p>
            <button type="button" className="btn btn-glass btn--sm" onClick={() => pickFilter('all')}>{t.works.clear}</button>
          </div>
        )}
      </div>
    </section>
  );
}
