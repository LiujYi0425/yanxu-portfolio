import { useRef } from 'react';
import { motion, useScroll, useSpring } from 'motion/react';
import { resumeData } from '../lib/content';
import { site, useI18n } from '../lib/i18n';
import { PrinterIcon } from './Icons';
import { SectionHeading } from './SectionHeading';

const EASE = [0.16, 1, 0.3, 1] as const;

export function Journey() {
  const { L, t } = useI18n();
  const timelineRef = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({
    target: timelineRef,
    offset: ['start 78%', 'end 56%'],
  });
  const beam = useSpring(scrollYProgress, { stiffness: 90, damping: 24, mass: 0.4 });

  return (
    <section id="journey" className="section journey" aria-labelledby="journey-title">
      <div className="container">
        <div className="print-header" aria-hidden="true">
          <strong>{L(site.brand.name)}</strong>
          <span>{L(site.brand.role)}</span>
          <span>{site.contact.email}</span>
        </div>

        <SectionHeading
          id="journey"
          eyebrow={t.journey.eyebrow}
          title={t.journey.title}
          lead={L(resumeData.intro)}
          aside={
            <button type="button" className="btn btn-glass btn--md btn-print" onClick={() => window.print()}>
              <PrinterIcon size={17} />
              <span>{t.journey.print}</span>
            </button>
          }
        />

        <div className="journey__grid">
          <aside className="journey__aside">
            <motion.div
              className="journey__summary glass accent-a1"
              initial={{ opacity: 0, y: 24 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: '-60px' }}
              transition={{ duration: 0.65, ease: EASE }}
            >
              <p className="mini-label">{t.journey.summaryLabel}</p>
              <p className="journey__summary-text">{L(resumeData.summary)}</p>
              <button type="button" className="btn btn-primary btn--md btn-print-main" onClick={() => window.print()}>
                <PrinterIcon size={16} />
                <span>{t.journey.print}</span>
              </button>
              <p className="journey__hint">{t.journey.printHint}</p>
              <p className="journey__demo">{t.journey.demoNote}</p>
            </motion.div>

            <motion.div
              className="toolkit glass accent-a2"
              initial={{ opacity: 0, y: 24 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: '-60px' }}
              transition={{ duration: 0.65, ease: EASE, delay: 0.08 }}
            >
              <p className="mini-label">{t.journey.toolkit}</p>
              <ul className="toolkit__list">
                {resumeData.toolkit.map((group) => (
                  <li key={group.group.zh} className={`toolkit__row accent-${group.accent}`}>
                    <span className="toolkit__group">
                      <i aria-hidden="true" />
                      {L(group.group)}
                    </span>
                    <ul className="toolkit__chips">
                      {group.items.map((item) => (
                        <li key={item}>{item}</li>
                      ))}
                    </ul>
                  </li>
                ))}
              </ul>
            </motion.div>
          </aside>

          <div className="journey__main">
            <div className="journey__subhead">
              <h3>{t.journey.experience}</h3>
              <span>{String(resumeData.experiences.length).padStart(2, '0')}</span>
            </div>

            <div className="timeline" ref={timelineRef}>
              <span className="timeline__rail" aria-hidden="true">
                <motion.i style={{ scaleY: beam }} />
              </span>

              {resumeData.experiences.map((exp, index) => (
                <motion.article
                  key={`${exp.period}-${index}`}
                  className={`timeline-card glass accent-${exp.accent}`}
                  initial={{ opacity: 0, y: 30 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, margin: '-50px' }}
                  transition={{ duration: 0.6, ease: EASE, delay: index * 0.05 }}
                >
                  <span className="timeline-card__node" aria-hidden="true" />
                  <div className="timeline-card__top">
                    <span className="period glass-pill">{exp.period}</span>
                    <h4>{L(exp.role)}</h4>
                  </div>
                  <p className="timeline-card__org">
                    {L(exp.org)} <i aria-hidden="true">·</i> {L(exp.location)}
                  </p>
                  <p className="timeline-card__desc">{L(exp.desc)}</p>
                  <ul className="timeline-card__points" aria-label={t.journey.pointsLabel}>
                    {exp.points.map((point) => (
                      <li key={point.zh}>{L(point)}</li>
                    ))}
                  </ul>
                  <ul className="tag-row">
                    {exp.tags.map((tag) => (
                      <li key={tag}>{tag}</li>
                    ))}
                  </ul>
                </motion.article>
              ))}
            </div>

            <div className="journey__subhead">
              <h3>{t.journey.education}</h3>
              <span>{String(resumeData.education.length).padStart(2, '0')}</span>
            </div>

            <div className="edu-grid">
              {resumeData.education.map((edu, index) => (
                <motion.article
                  key={edu.period + index}
                  className={`edu-card glass accent-${edu.accent}`}
                  initial={{ opacity: 0, y: 24 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, margin: '-50px' }}
                  transition={{ duration: 0.55, ease: EASE, delay: index * 0.07 }}
                >
                  <span className="period glass-pill">{edu.period}</span>
                  <h4>{L(edu.title)}</h4>
                  <p className="edu-card__org">{L(edu.org)}</p>
                  <p className="edu-card__note">{L(edu.note)}</p>
                </motion.article>
              ))}
            </div>
          </div>
        </div>

        <p className="print-footer" aria-hidden="true">
          {t.journey.printFooter} · PRISM
        </p>
      </div>
    </section>
  );
}
