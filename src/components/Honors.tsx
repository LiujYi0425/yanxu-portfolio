import { type PointerEvent } from 'react';
import { motion } from 'motion/react';
import { achievementsData } from '../lib/content';
import { useI18n } from '../lib/i18n';
import { applyPointer, resetPointer } from '../lib/pointer';
import { FlagIcon, FileTextIcon, TrophyIcon } from './Icons';
import { BorderBeam } from './BorderBeam';
import { SectionHeading } from './SectionHeading';

const EASE = [0.16, 1, 0.3, 1] as const;

function TypeIcon({ type }: { type: 'award' | 'milestone' | 'published' }) {
  if (type === 'published') return <FileTextIcon size={15} />;
  if (type === 'milestone') return <FlagIcon size={15} />;
  return <TrophyIcon size={15} />;
}

export function Honors() {
  const { L, t } = useI18n();
  const { featured, items } = achievementsData;
  const pointer = (event: PointerEvent<HTMLElement>) => applyPointer(event.currentTarget, event, 8);
  const leave = (event: PointerEvent<HTMLElement>) => resetPointer(event.currentTarget);
  const count = items.length + 1;

  return (
    <section id="honors" className="section honors" aria-labelledby="honors-title">
      <div className="container">
        <SectionHeading
          id="honors"
          eyebrow={t.honors.eyebrow}
          zh={t.accents.honors}
          title={t.honors.title}
          lead={L(achievementsData.intro)}
          aside={
            <span className="count-pill glass-pill">
              <strong>{String(count).padStart(2, '0')}</strong> {t.honors.countUnit}
            </span>
          }
        />

        <div className="honors__grid">
          <motion.article
            className={`honor-featured glass accent-${featured.accent}`}
            initial={{ opacity: 0, y: 30 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: '-60px' }}
            transition={{ duration: 0.7, ease: EASE }}
            onPointerMove={pointer}
            onPointerLeave={leave}
          >
            <BorderBeam size={110} duration={10} colorFrom="var(--ca)" colorTo="var(--cb)" borderWidth={1.5} />
            <div className="honor-featured__top">
              <span className="pill pill--accent"><SparkleDot />{L(featured.badge)}</span>
              <span className="honor-featured__year">{featured.year}</span>
            </div>
            <h3 className="honor-featured__title">{L(featured.title)}</h3>
            <p className="honor-featured__org">{L(featured.org)}</p>
            <p className="honor-featured__desc">{L(featured.desc)}</p>
            <ul className="tag-row honor-featured__tags">
              {featured.tags.map((tag) => <li key={tag}>{tag}</li>)}
            </ul>
          </motion.article>

          <div className="honor-wall">
            {items.map((item, index) => (
              <motion.article
                key={item.id}
                className={`honor-card glass accent-${item.accent} honor-card--${item.type}`}
                initial={{ opacity: 0, y: 26 }}
                whileInView={{ opacity: 1, y: 0 }}
                whileHover={{ y: -4 }}
                viewport={{ once: true, margin: '-50px' }}
                transition={{ duration: 0.55, ease: EASE, delay: index * 0.045 }}
                onPointerMove={pointer}
                onPointerLeave={leave}
              >
                <div className="honor-card__top">
                  <span className="honor-card__type">
                    <TypeIcon type={item.type} />
                    {t.honors.types[item.type]}
                  </span>
                  <span className="honor-card__year">{item.year}</span>
                </div>
                <h3 className="honor-card__title">{L(item.title)}</h3>
                <p className="honor-card__org">{L(item.org)}</p>
                <p className="honor-card__project">{L(item.project)}</p>
                <p className="honor-card__note">{L(item.note)}</p>
              </motion.article>
            ))}
          </div>
        </div>
        <p className="honors__note">{t.honors.allNote}</p>
      </div>
    </section>
  );
}

function SparkleDot() {
  return <span className="spark-dot" aria-hidden="true" />;
}

