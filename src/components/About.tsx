import type { PointerEvent } from 'react';
import { motion } from 'motion/react';
import { site, useI18n } from '../lib/i18n';
import { assetUrl } from '../lib/asset';
import { usePrefersReducedMotion } from '../lib/hooks';
import { SectionHeading } from './SectionHeading';
import { SparkleIcon } from './Icons';

const EASE = [0.16, 1, 0.3, 1] as const;

export function About() {
  const { L, t } = useI18n();
  const reduced = usePrefersReducedMotion();
  const { about } = site;

  const spotlight = (event: PointerEvent<HTMLElement>) => {
    if (event.pointerType !== 'mouse' || reduced) return;
    const el = event.currentTarget;
    const rect = el.getBoundingClientRect();
    el.style.setProperty('--mx', `${(((event.clientX - rect.left) / rect.width) * 100).toFixed(2)}%`);
    el.style.setProperty('--my', `${(((event.clientY - rect.top) / rect.height) * 100).toFixed(2)}%`);
  };

  return (
    <section id="about" className="section about" aria-labelledby="about-title">
      <div className="container">
        <SectionHeading
          id="about"
          eyebrow={t.about.eyebrow}
          title={t.about.title}
          lead={L(about.lead)}
          aside={
            <span className="count-pill glass-pill">
              <strong>{String(about.skills.length).padStart(2, '0')}</strong> {t.about.skillsLabel}
            </span>
          }
        />

        <div className="about__grid">
          <motion.aside
            className="profile glass accent-a1"
            initial={{ opacity: 0, x: -28 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true, margin: '-70px' }}
            transition={{ duration: 0.75, ease: EASE }}
          >
            <div className="profile__visual">
              <span className="profile__halo" aria-hidden="true" />
              <img
                src={assetUrl(about.avatar)}
                alt={L(about.avatarAlt)}
                width={700}
                height={700}
                loading="lazy"
                decoding="async"
              />
              <span className="profile__badge glass-pill">
                <i className="pulse-dot" aria-hidden="true" />
                {L(site.brand.status)}
              </span>
            </div>

            <div className="profile__body">
              <p className="eyebrow">
                <i className="eyebrow__dot" aria-hidden="true" />
                {t.about.profileLabel}
              </p>
              <h3 className="profile__name">{L(site.brand.name)}</h3>
              <p className="profile__role">{L(site.brand.role)}</p>
              <p className="profile__loc">
                {L(site.brand.location)} <span aria-hidden="true">·</span> {site.brand.timezone}
              </p>

              <blockquote className="profile__quote">
                <span aria-hidden="true">“</span>
                {L(about.quote)}
              </blockquote>

              <dl className="profile__facts" aria-label={t.about.factsLabel}>
                {about.facts.map((fact) => (
                  <div key={fact.label.zh}>
                    <dt>{L(fact.label)}</dt>
                    <dd>{fact.value}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </motion.aside>

          <div className="about__content">
            <motion.div
              className="about__bio"
              initial={{ opacity: 0, y: 24 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: '-70px' }}
              transition={{ duration: 0.65, ease: EASE }}
            >
              <p className="mini-label">{t.about.bioLabel}</p>
              {about.paragraphs.map((paragraph) => (
                <p key={paragraph.zh}>{L(paragraph)}</p>
              ))}
              <div className="about__exploring">
                <span className="mini-label">{L(about.expandingLabel)}</span>
                <ul>
                  {about.expanding.map((entry, index) => (
                    <li key={entry.zh} className={`glass-pill accent-a${(index % 6) + 1}`}>
                      {L(entry)}
                    </li>
                  ))}
                </ul>
              </div>
            </motion.div>

            <div className="skills-head">
              <h3>{t.about.skillsLabel}</h3>
              <p>{t.about.skillsHint}</p>
            </div>

            <div className="skills-grid">
              {about.skills.map((skill, index) => (
                <motion.article
                  key={skill.id}
                  className={`skill-card glass accent-${skill.accent}`}
                  initial={{ opacity: 0, y: 28, scale: 0.97 }}
                  whileInView={{ opacity: 1, y: 0, scale: 1 }}
                  viewport={{ once: true, margin: '-50px' }}
                  transition={{ duration: 0.55, ease: EASE, delay: index * 0.055 }}
                  onPointerMove={spotlight}
                >
                  <div className="skill-card__top">
                    <span className="skill-card__glyph" aria-hidden="true">
                      <SparkleIcon size={18} />
                    </span>
                    <span className="skill-card__index" aria-hidden="true">
                      {skill.index}
                    </span>
                  </div>
                  <p className="skill-card__kicker">{L(skill.kicker)}</p>
                  <h4>{L(skill.title)}</h4>
                  <p className="skill-card__desc">{L(skill.desc)}</p>
                  <ul className="tag-row">
                    {skill.tags.map((tag) => (
                      <li key={tag}>{tag}</li>
                    ))}
                  </ul>
                </motion.article>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
