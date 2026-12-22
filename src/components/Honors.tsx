import { motion } from 'motion/react';
import { achievementsData } from '../lib/content';
import { useI18n } from '../lib/i18n';
import { FlagIcon, FileTextIcon, TrophyIcon } from './Icons';
import { PrismIcon } from './icons-extra';
import { BorderBeam } from './BorderBeam';
import { SectionHeading } from './SectionHeading';

function TypeIcon({ type }: { type: 'award' | 'milestone' | 'published' }) {
  if (type === 'milestone') return <FlagIcon size={15} />;
  if (type === 'published') return <FileTextIcon size={15} />;
  return <TrophyIcon size={15} />;
}

const EASE = [0.16, 1, 0.3, 1] as const;

export function Honors() {
  const { L, t } = useI18n();
  const { featured, items } = achievementsData;
  const total = items.length + 1;

  return (
    <section id="honors" className="section honors" aria-labelledby="honors-title">
      <div className="container">
        <SectionHeading
          id="honors"
          eyebrow={t.honors.eyebrow}
          title={t.honors.title}
          lead={L(achievementsData.intro)}
          aside={
            <span className="count-pill glass-pill">
              <strong>{String(total).padStart(2, '0')}</strong> {t.honors.countUnit}
            </span>
          }
        />

        <div className="honors__grid">
          <motion.article
            className={`honor-featured glass accent-${featured.accent}`}
            initial={{ opacity: 0, y: 36, scale: 0.97 }}
            whileInView={{ opacity: 1, y: 0, scale: 1 }}
            viewport={{ once: true, margin: '-70px' }}
            transition={{ duration: 0.75, ease: EASE }}
          >
            <BorderBeam size={130} duration={10} delay={2} colorFrom="var(--ca)" colorTo="var(--cb)" />
            <div className="honor-featured__aura" aria-hidden="true">
              <span />
              <span />
              <span />
              <PrismIcon size={86} />
            </div>

            <div className="honor-featured__top">
              <span className="pill pill--accent">
                <TypeIcon type="award" />
                {L(featured.badge)}
              </span>
              <span className="honor-featured__year">{featured.year}</span>
            </div>

            <h3 className="honor-featured__title">{L(featured.title)}</h3>
            <p className="honor-featured__org">{L(featured.org)}</p>
            <p className="honor-featured__desc">{L(featured.desc)}</p>

            <ul className="honor-featured__tags">
              {featured.tags.map((tag) => (
                <li key={tag}>{tag}</li>
              ))}
            </ul>
          </motion.article>

          <div className="honor-wall">
            {items.map((item, index) => (
              <motion.article
                key={item.id}
                className={`honor-card glass accent-${item.accent} honor-card--${item.type}`}
                initial={{ opacity: 0, y: 26, scale: 0.97 }}
                whileInView={{ opacity: 1, y: 0, scale: 1 }}
                viewport={{ once: true, margin: '-50px' }}
                transition={{ duration: 0.55, ease: EASE, delay: index * 0.045 }}
              >
                <div className="honor-card__top">
                  <span className="pill pill--glass honor-card__type">
                    <TypeIcon type={item.type} />
                    {t.honors.types[item.type]}
                  </span>
                  <span className="honor-card__year">{item.year}</span>
                </div>
                <h3 className="honor-card__title">{L(item.title)}</h3>
                <p className="honor-card__org">{L(item.org)}</p>
                <p className="honor-card__project">
                  <i aria-hidden="true" />
                  {L(item.project)}
                </p>
                <p className="honor-card__note">{L(item.note)}</p>
                <span className="honor-card__halo" aria-hidden="true" />
              </motion.article>
            ))}
          </div>
        </div>

        <p className="section-note">{t.honors.allNote}</p>
      </div>
    </section>
  );
}
