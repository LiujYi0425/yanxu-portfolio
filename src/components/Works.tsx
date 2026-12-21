import { useMemo, useState, type CSSProperties, type PointerEvent } from 'react';
import { flushSync } from 'react-dom';
import worksJson from '../content/works.json';
import { useI18n } from '../lib/i18n';
import { assetUrl } from '../lib/asset';
import { prefersReducedMotion } from '../lib/hooks';
import { track } from '../lib/analytics';
import { useWorkLink } from '../lib/workLink';
import type { Work, WorksData } from '../types';
import { ArrowUpRight, ArrowRight } from './Icons';
import { SectionHeader } from './SectionHeader';
import { WorkDialog } from './WorkDialog';

const worksData = worksJson as unknown as WorksData;

function WorkCard({
  work,
  categoryLabel,
  onOpen,
}: {
  work: Work;
  categoryLabel: string;
  onOpen: (work: Work) => void;
}) {
  const { L, t } = useI18n();
  const handleLink = useWorkLink();

  const handleMove = (event: PointerEvent<HTMLElement>) => {
    if (event.pointerType !== 'mouse' || prefersReducedMotion()) return;
    const el = event.currentTarget;
    const rect = el.getBoundingClientRect();
    const px = (event.clientX - rect.left) / rect.width;
    const py = (event.clientY - rect.top) / rect.height;
    el.style.setProperty('--mx', `${(px * 100).toFixed(2)}%`);
    el.style.setProperty('--my', `${(py * 100).toFixed(2)}%`);
    el.style.setProperty('--ry', `${((px - 0.5) * 4.2).toFixed(2)}deg`);
    el.style.setProperty('--rx', `${((0.5 - py) * 3.2).toFixed(2)}deg`);
  };

  const handleLeave = (event: PointerEvent<HTMLElement>) => {
    const el = event.currentTarget;
    el.style.setProperty('--mx', '50%');
    el.style.setProperty('--my', '50%');
    el.style.setProperty('--rx', '0deg');
    el.style.setProperty('--ry', '0deg');
  };

  const direct = work.links[0];

  return (
    <article
      className={`work-card work-card--${work.span} c-${work.color}`}
      onPointerMove={handleMove}
      onPointerLeave={handleLeave}
    >
      <div className="work-cover">
        <img
          src={assetUrl(work.cover)}
          alt={L(work.coverAlt)}
          width={1200}
          height={900}
          loading="lazy"
          decoding="async"
        />
        <span className="work-cover-wash" aria-hidden="true" />
        <span className="work-spotlight" aria-hidden="true" />
        <span className="work-badge">
          <i aria-hidden="true" />
          {categoryLabel}
        </span>
        <span className="work-year">{work.year}</span>
        <span className="work-index" aria-hidden="true">
          {work.index}
        </span>
        <span className="work-view" aria-hidden="true">
          <span>{t.works.cardOpen}</span>
          <ArrowUpRight size={18} />
        </span>
        <span className="work-corner" aria-hidden="true" />
      </div>

      <div className="work-body">
        <div className="work-heading">
          <h3>{L(work.title)}</h3>
          <p className="work-sub">{L(work.subtitle)}</p>
        </div>
        <p className="work-summary">{L(work.summary)}</p>
        <ul className="work-tags" aria-label={t.works.tags}>
          {work.tags.map((tag) => (
            <li key={tag}>{tag}</li>
          ))}
        </ul>

        {direct && direct.url && (
          <a
            className="work-direct"
            href={direct.url}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(event) => handleLink(event, direct, work.id)}
          >
            <span>{t.works.direct}</span>
            <ArrowUpRight size={15} />
          </a>
        )}
      </div>

      <button
        type="button"
        className="work-open"
        onClick={() => onOpen(work)}
        aria-label={`${t.works.cardOpen}：${L(work.title)}`}
      />
    </article>
  );
}

export function Works() {
  const { t, locale } = useI18n();
  const [filter, setFilter] = useState('all');
  const [selected, setSelected] = useState<Work | null>(null);
  const all = worksData.items;

  const visible = useMemo(
    () => (filter === 'all' ? all : all.filter((work) => work.category === filter)),
    [all, filter],
  );

  const labelFor = (id: string) => {
    const category = worksData.categories.find((item) => item.id === id);
    return category ? (locale === 'zh' ? category.zh : category.en) : id;
  };

  const changeFilter = (next: string) => {
    if (next === filter) return;
    track('works_filter', { category: next });
    const apply = () => flushSync(() => setFilter(next));
    const doc = document as Document & { startViewTransition?: (cb: () => void) => unknown };
    if (typeof doc.startViewTransition === 'function' && !prefersReducedMotion()) {
      doc.startViewTransition(apply);
    } else {
      apply();
    }
  };

  const openWork = (work: Work) => {
    track('work_open', { id: work.id, category: work.category });
    setSelected(work);
  };

  return (
    <section id="works" className="section works" aria-labelledby="works-title">
      <div className="container">
        <SectionHeader id="works" />

        <div className="works-toolbar" data-reveal>
          <div className="works-filters" role="group" aria-label={t.works.filterLabel}>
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
                  className={`filter-chip c-${category.color} ${pressed ? 'is-active' : ''}`}
                  aria-pressed={pressed}
                  onClick={() => changeFilter(category.id)}
                >
                  <i className="filter-dot" aria-hidden="true" />
                  <span>{locale === 'zh' ? category.zh : category.en}</span>
                  <sup>{String(count).padStart(2, '0')}</sup>
                </button>
              );
            })}
          </div>
          <p className="works-count" aria-live="polite">
            {t.works.showing} <strong>{visible.length}</strong> / {all.length} {t.works.countUnit}
          </p>
        </div>

        {visible.length > 0 ? (
          <div
            className={`works-grid ${visible.length === 1 ? 'works-grid--solo' : ''}`}
            key={filter}
          >
            {visible.map((work, index) => (
              <div
                className={`works-cell works-cell--${work.span}`}
                key={work.id}
                style={{ '--i': index } as CSSProperties}
              >
                <WorkCard work={work} categoryLabel={labelFor(work.category)} onOpen={openWork} />
              </div>
            ))}
          </div>
        ) : (
          <div className="works-empty">
            <p>{t.works.empty}</p>
            <button type="button" className="btn btn--line btn--md" onClick={() => changeFilter('all')}>
              {t.works.clear}
              <ArrowRight size={16} />
            </button>
          </div>
        )}
      </div>

      <WorkDialog
        work={selected}
        works={all}
        onClose={() => setSelected(null)}
        onNavigate={(next) => {
          track('work_open', { id: next.id, category: next.category, via: 'dialog-nav' });
          setSelected(next);
        }}
      />
    </section>
  );
}
