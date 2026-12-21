import { useEffect, useRef } from 'react';
import resumeJson from '../content/resume.json';
import { site, useI18n } from '../lib/i18n';
import type { ResumeData } from '../types';
import { PrinterIcon } from './Icons';
import { SectionHeader } from './SectionHeader';

const resume = resumeJson as unknown as ResumeData;

export function Vitae() {
  const { L, t, locale } = useI18n();
  const timelineRef = useRef<HTMLDivElement>(null);

  /* Scroll-linked ink line that fills along the timeline */
  useEffect(() => {
    const el = timelineRef.current;
    if (!el) return;
    let raf = 0;
    const update = () => {
      raf = 0;
      const rect = el.getBoundingClientRect();
      const anchor = window.innerHeight * 0.62;
      const raw = (anchor - rect.top) / Math.max(rect.height, 1);
      const progress = Math.min(1, Math.max(0, raw));
      el.style.setProperty('--timeline-progress', `${(progress * 100).toFixed(1)}%`);
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, []);

  return (
    <section id="vitae" className="section vitae" aria-labelledby="vitae-title">
      <div className="container">
        <div className="print-header" aria-hidden="true">
          <strong>{L(site.brand.name)}</strong>
          <span>{L(site.brand.role)}</span>
          <span>{site.contact.email}</span>
        </div>

        <SectionHeader id="vitae" />

        <div className="vitae-grid">
          <aside className="vitae-aside" data-reveal>
            <div className="vitae-card">
              <span className="vitae-card-mark" aria-hidden="true">
                历
              </span>
              <p className="eyebrow">{t.vitae.summaryLabel}</p>
              <p className="vitae-summary">{L(resume.summary)}</p>

              <button
                type="button"
                className="btn btn--line btn--md btn-print"
                onClick={() => window.print()}
              >
                <PrinterIcon size={17} />
                <span>{t.vitae.print}</span>
              </button>
              <p className="vitae-hint">{t.vitae.printHint}</p>
              <p className="vitae-demo">{t.vitae.demoNote}</p>
            </div>
          </aside>

          <div className="vitae-main">
            <div className="vitae-block" data-reveal>
              <div className="vitae-block-head">
                <h3>{t.vitae.experience}</h3>
                <span lang="en">{t.vitae.experienceEn}</span>
                <i aria-hidden="true" />
              </div>

              <div className="timeline-wrap" ref={timelineRef}>
                <span className="timeline-track" aria-hidden="true">
                  <i className="timeline-progress" />
                </span>
                <ol className="timeline">
                  {resume.experiences.map((exp, index) => (
                    <li key={`${exp.period}-${index}`} className={`timeline-item c-${exp.color}`}>
                      <span className="timeline-node" aria-hidden="true" />
                      <p className="timeline-period">{exp.period}</p>
                      <div className="timeline-card">
                        <div className="timeline-head">
                          <h4>{L(exp.role)}</h4>
                          <p>
                            {L(exp.org)} <span aria-hidden="true">·</span> {L(exp.location)}
                          </p>
                        </div>
                        <p className="timeline-desc">{L(exp.desc)}</p>
                        <ul className="timeline-points" aria-label={t.vitae.pointsLabel}>
                          {exp.points.map((point) => (
                            <li key={point.zh}>{L(point)}</li>
                          ))}
                        </ul>
                        <ul className="tag-row" aria-label={t.works.tags}>
                          {exp.tags.map((tag) => (
                            <li key={tag}>{tag}</li>
                          ))}
                        </ul>
                      </div>
                    </li>
                  ))}
                </ol>
              </div>
            </div>

            <div className="vitae-two" data-reveal>
              <div className="vitae-edu">
                <div className="vitae-block-head">
                  <h3>{t.vitae.education}</h3>
                  <span lang="en">{t.vitae.educationEn}</span>
                  <i aria-hidden="true" />
                </div>
                <ul className="edu-list">
                  {resume.education.map((edu) => (
                    <li key={edu.period} className={`edu-item c-${edu.color}`}>
                      <span className="edu-period">{edu.period}</span>
                      <h4>{L(edu.title)}</h4>
                      <p className="edu-org">{L(edu.org)}</p>
                      <p className="edu-note">{L(edu.note)}</p>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="vitae-toolkit">
                <div className="vitae-block-head">
                  <h3>{t.vitae.toolkit}</h3>
                  <span lang="en">{t.vitae.toolkitEn}</span>
                  <i aria-hidden="true" />
                </div>
                <ul className="toolkit-list">
                  {resume.toolkit.map((group) => (
                    <li key={group.group.zh} className={`toolkit-group c-${group.color}`}>
                      <span className="toolkit-group-name">
                        <i aria-hidden="true" />
                        {L(group.group)}
                      </span>
                      <ul className="toolkit-chips">
                        {group.items.map((item) => (
                          <li key={item}>{item}</li>
                        ))}
                      </ul>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </div>

        <p className="print-footer" aria-hidden="true">
          {t.vitae.printFooter} · {locale === 'zh' ? site.brand.name.zh : site.brand.name.en}
        </p>
      </div>
    </section>
  );
}
