import { useRef } from 'react';
import { motion, useScroll, useSpring, useTransform } from 'motion/react';
import { resumeData } from '../lib/content';
import { useI18n } from '../lib/i18n';
import { usePrefersReducedMotion } from '../lib/hooks';
import { CheckIcon, PrinterIcon } from './Icons';
import { SectionHeading } from './SectionHeading';

const EASE = [0.16, 1, 0.3, 1] as const;

export function Journey() {
  const { L, t } = useI18n();
  const reduced = usePrefersReducedMotion();
  const timelineRef = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: timelineRef, offset: ['start 0.85', 'end 0.6'] });
  const rawScale = useTransform(scrollYProgress, [0, 1], [0, 1]);
  const scaleY = useSpring(rawScale, { stiffness: 120, damping: 26, mass: 0.4 });

  return (
    <section id="journey" className="section journey" aria-labelledby="journey-title">
      <div className="print-header" aria-hidden="true">
        <span>{t.journey.printTitle}</span>
        <span>PRISM · PORTFOLIO</span>
      </div>

      <div className="container">
        <SectionHeading
          id="journey"
          eyebrow={t.journey.eyebrow}
          zh={t.accents.journey}
          title={t.journey.title}
          lead={L(resumeData.intro)}
          aside={<span className="count-pill glass-pill"><strong>{String(resumeData.experiences.length).padStart(2, '0')}</strong> {t.journey.experience}</span>}
        />

        <div className="journey__grid">
          <aside className="journey__side">
            <motion.div
              className="journey__summary glass accent-a5"
              initial={{ opacity: 0, y: 26 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: '-60px' }}
              transition={{ duration: 0.65, ease: EASE }}
            >
              <p className="eyebrow"><i className="eyebrow__dot" aria-hidden="true" />{t.journey.summaryLabel}</p>
              <p className="journey__summary-text">{L(resumeData.summary)}</p>
              <div className="journey__print">
                <button type="button" className="btn btn-primary btn--md" onClick={() => window.print()}>
                  <PrinterIcon size={16} />
                  <span>{t.journey.print}</span>
                </button>
                <p className="journey__hint">{t.journey.printHint}</p>
              </div>
            </motion.div>

            <motion.div
              className="toolkit glass accent-a2"
              initial={{ opacity: 0, y: 24 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: '-50px' }}
              transition={{ duration: 0.6, ease: EASE, delay: 0.06 }}
            >
              <p className="mini-label">{t.journey.toolkit}</p>
              <ul className="toolkit__list">
                {resumeData.toolkit.map((group) => (
                  <li key={group.group.en} className={`toolkit__row accent-${group.accent}`}>
                    <span className="toolkit__group">{L(group.group)}</span>
                    <ul className="toolkit__chips">
                      {group.items.map((item) => <li key={item}>{item}</li>)}
                    </ul>
                  </li>
                ))}
              </ul>
            </motion.div>
          </aside>

          <div className="journey__main">
            <h3 className="mini-label">{t.journey.experience}</h3>
            <div className="timeline" ref={timelineRef}>
              <span className="timeline__track" aria-hidden="true">
                <motion.i style={reduced ? undefined : { scaleY }} />
              </span>
              {resumeData.experiences.map((exp, index) => (
                <motion.article
                  key={`${exp.role.en}-${index}`}
                  className={`timeline-item accent-${exp.accent}`}
                  data-effect={index % 2 === 0 ? 'slide' : 'spring'}
                  initial={{ opacity: 0, y: 26 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, margin: '-50px' }}
                  transition={{ duration: 0.6, ease: EASE, delay: index * 0.04 }}
                >
                  <span className="timeline-node" aria-hidden="true" />
                  <div className="timeline-card glass">
                    <p className="timeline-period">{exp.period}</p>
                    <div className="timeline-card__top">
                      <h4>{L(exp.role)}</h4>
                      <p>{L(exp.org)} <span aria-hidden="true">·</span> {L(exp.location)}</p>
                    </div>
                    <p className="timeline-desc">{L(exp.desc)}</p>
                    <ul className="timeline-points" aria-label={t.journey.pointsLabel}>
                      {exp.points.map((point) => (
                        <li key={point.en}><CheckIcon size={14} />{L(point)}</li>
                      ))}
                    </ul>
                    <ul className="tag-row">
                      {exp.tags.map((tag) => <li key={tag}>{tag}</li>)}
                    </ul>
                  </div>
                </motion.article>
              ))}
            </div>

            <h3 className="mini-label journey__edu-title">{t.journey.education}</h3>
            <div className="edu-grid">
              {resumeData.education.map((edu, index) => (
                <motion.article
                  key={`${edu.title.en}-${index}`}
                  className={`edu-card glass accent-${edu.accent}`}
                  initial={{ opacity: 0, y: 22 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, margin: '-50px' }}
                  transition={{ duration: 0.55, ease: EASE, delay: index * 0.06 }}
                >
                  <p className="timeline-period">{edu.period}</p>
                  <h4>{L(edu.title)}</h4>
                  <p className="edu-card__org">{L(edu.org)}</p>
                  <p className="edu-card__note">{L(edu.note)}</p>
                </motion.article>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="print-footer" aria-hidden="true">
        <span>{t.journey.printFooter} · PRISM</span>
      </div>
    </section>
  );
}
