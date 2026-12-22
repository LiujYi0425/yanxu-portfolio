import { useState, type CSSProperties, type PointerEvent } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { useI18n } from '../lib/i18n';
import { worksData } from '../lib/content';
import { assetUrl } from '../lib/asset';
import { usePrefersReducedMotion } from '../lib/hooks';
import { useWorkLink } from '../lib/workLink';
import { track } from '../lib/analytics';
import type { Work } from '../types';
import { ArrowRight, ArrowUpRight } from './Icons';
import { SectionHeading } from './SectionHeading';

interface WorksProps {
  onOpenWork: (id: string) => void;
}

function WorkCard({
  work,
  index,
  categoryLabel,
  onOpen,
}: {
  work: Work;
  index: number;
  categoryLabel: string;
  onOpen: (id: string) => void;
}) {
  const { L, t } = useI18n();
  const handleLink = useWorkLink();
  const reduced = usePrefersReducedMotion();
  const direct = work.links[0];

  const onMove = (event: PointerEvent<HTMLElement>) => {
    if (event.pointerType !== 'mouse' || reduced) return;
    const el = event.currentTarget;
    const rect = el.getBoundingClientRect();
    const px = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
    const py = Math.min(1, Math.max(0, (event.clientY - rect.top) / rect.height));
    el.style.setProperty('--mx', `${(px * 100).toFixed(2)}%`);
    el.style.setProperty('--my', `${(py * 100).toFixed(2)}%`);
    el.style.setProperty('--ry', `${((px - 0.5) * 10).toFixed(2)}deg`);
    el.style.setProperty('--rx', `${((0.5 - py) * 8).toFixed(2)}deg`);
    el.style.setProperty('--tx', `${((px - 0.5) * 12).toFixed(2)}px`);
    el.style.setProperty('--ty', `${((py - 0.5) * 12).toFixed(2)}px`);
  };

  const onLeave = (event: PointerEvent<HTMLElement>) => {
    const el = event.currentTarget;
    el.style.setProperty('--mx', '50%');
    el.style.setProperty('--my', '50%');
    el.style.setProperty('--rx', '0deg');
    el.style.setProperty('--ry', '0deg');
    el.style.setProperty('--tx', '0px');
    el.style.setProperty('--ty', '0px');
  };

  return (
    <motion.article
      layout
      initial={{ opacity: 0, y: 34, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, scale: 0.95, transition: { duration: 0.18 } }}
      transition={{ duration: 0.62, ease: [0.16, 1, 0.3, 1], delay: index * 0.055 }}
      className={`work-card glass accent-${work.accent}`}
      data-effect={work.effect}
      onPointerMove={onMove}
      onPointerLeave={onLeave}
    >
      <div className="work-card__inner">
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
          <span className="work-card__glow" aria-hidden="true" />
          <span className="work-card__sheen" aria-hidden="true" />
          <span className="work-card__lens" aria-hidden="true" />
          <span className="work-card__badges">
            <span className="pill pill--glass">{categoryLabel}</span>
            <span className="pill pill--glass">{work.year}</span>
          </span>
          <span className="work-card__index" aria-hidden="true">
            {work.index}
          </span>
          <span className="work-card__effect-tag" aria-hidden="true">
            {work.effect}
          </span>
        </div>

        <div className="work-card__body">
          <div className="work-card__heading">
            <h3>{L(work.title)}</h3>
            <p>{L(work.subtitle)}</p>
          </div>
          <p className="work-card__summary">{L(work.summary)}</p>
          <div className="work-card__foot">
            <ul className="tag-row" aria-label={t.works.tags}>
              {work.tags.map((tag) => (
                <li key={tag}>{tag}</li>
              ))}
            </ul>
            <span className="work-card__more" aria-hidden="true">
              {t.works.cardOpen}
              <ArrowRight size={14} />
            </span>
          </div>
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
          <ArrowUpRight size={14} />
        </a>
      )}
    </motion.article>
  );
}

export function Works({ onOpenWork }: WorksProps) {
  const { L, t, locale } = useI18n();
  const [filter, setFilter] = useState('all');
  const all = worksData.items;
  const visible = filter === 'all' ? all : all.filter((work) => work.category === filter);

  const labelFor = (id: string) => {
    const category = worksData.categories.find((item) => item.id === id);
    return category ? (locale === 'zh' ? category.zh : category.en) : id;
  };

  const changeFilter = (next: string) => {
    if (next === filter) return;
    track('works_filter', { category: next });
    setFilter(next);
  };

  return (
    <section id="work" className="section works" aria-labelledby="work-title">
      <div className="container">
        <SectionHeading
          id="work"
          eyebrow={t.works.eyebrow}
          title={t.works.title}
          lead={L(worksData.intro)}
        />

        <div className="filter-bar">
          <div className="filter-chips" role="group" aria-label={t.works.filterLabel}>
            {worksData.categories.map((category) => {
              const count =
                category.id === 'all'
                  ? all.length
                  : all.filter((work) => work.category === category.id).length;
              const pressed = filter === category.id;
              return (
                <button
                  key={category.id}
                  type="button"
                  className={`filter-chip glass-pill ${pressed ? 'is-active' : ''}`}
                  aria-pressed={pressed}
                  onClick={() => changeFilter(category.id)}
                >
                  <span>{locale === 'zh' ? category.zh : category.en}</span>
                  <sup>{String(count).padStart(2, '0')}</sup>
                </button>
              );
            })}
          </div>
          <p className="filter-count" aria-live="polite">
            {t.works.showing} <strong>{String(visible.length).padStart(2, '0')}</strong> / {String(all.length).padStart(2, '0')}{' '}
            {t.works.countUnit}
          </p>
        </div>

        {visible.length > 0 ? (
          <motion.div
            layout
            className={`works-grid ${visible.length === 1 ? 'works-grid--solo' : ''}`}
          >
            <AnimatePresence mode="popLayout" initial={false}>
              {visible.map((work, index) => (
                <div
                  key={work.id}
                  className={`works-cell works-cell--${work.span}`}
                  style={{ '--i': index } as CSSProperties}
                >
                  <WorkCard
                    work={work}
                    index={index}
                    categoryLabel={labelFor(work.category)}
                    onOpen={(id) => {
                      track('work_open', { id });
                      onOpenWork(id);
                    }}
                  />
                </div>
              ))}
            </AnimatePresence>
          </motion.div>
        ) : (
          <div className="works-empty glass">
            <p>{t.works.empty}</p>
            <button type="button" className="btn btn-glass btn--md" onClick={() => changeFilter('all')}>
              {t.works.clear}
              <ArrowRight size={16} />
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
