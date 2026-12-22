import { useState, type PointerEvent } from 'react';
import { motion } from 'motion/react';
import { site, useI18n } from '../lib/i18n';
import { assetUrl } from '../lib/asset';
import { applyPointer, burstFromEvent, resetPointer, type RippleBurstState } from '../lib/pointer';
import { SparkleIcon } from './Icons';
import { RippleBurst } from './RippleBurst';
import { SectionHeading } from './SectionHeading';

const EASE = [0.16, 1, 0.3, 1] as const;

export function About() {
  const { L, t } = useI18n();
  const about = site.about;
  const [ripple, setRipple] = useState<(RippleBurstState & { id: string }) | null>(null);

  const onSkillMove = (event: PointerEvent<HTMLElement>) => applyPointer(event.currentTarget, event, 8);
  const onSkillLeave = (event: PointerEvent<HTMLElement>) => resetPointer(event.currentTarget);
  const onSkillDown = (event: PointerEvent<HTMLElement>, id: string) => {
    setRipple({ ...burstFromEvent(event), id });
    window.setTimeout(() => setRipple((prev) => (prev?.id === id ? null : prev)), 950);
  };

  return (
    <section id="about" className="section about" aria-labelledby="about-title">
      <div className="container">
        <SectionHeading
          id="about"
          eyebrow={t.about.eyebrow}
          zh={t.accents.about}
          title={t.about.title}
          lead={L(about.lead)}
          aside={<span className="count-pill glass-pill"><strong>{String(about.skills.length).padStart(2, '0')}</strong> {t.about.skillsLabel}</span>}
        />

        <div className="about__grid">
          <motion.aside
            className="profile-card glass accent-a7"
            initial={{ opacity: 0, y: 30 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: '-60px' }}
            transition={{ duration: 0.7, ease: EASE }}
            onPointerMove={(e) => applyPointer(e.currentTarget, e, 6)}
            onPointerLeave={(e) => resetPointer(e.currentTarget)}
          >
            <div className="profile-card__media">
              <img src={assetUrl(about.avatar)} alt={L(about.avatarAlt)} width={700} height={700} loading="lazy" decoding="async" />
              <span className="profile-card__badge glass-pill"><SparkleIcon size={13} />{t.about.avatarBadge}</span>
            </div>
            <blockquote className="profile-card__quote">{L(about.quote)}</blockquote>
            <dl className="profile-card__facts" aria-label={t.about.factsLabel}>
              {about.facts.map((fact) => (
                <div key={fact.value}>
                  <dt>{fact.value}</dt>
                  <dd>{L(fact.label)}</dd>
                </div>
              ))}
            </dl>
            <div className="profile-card__expanding">
              <span className="mini-label">{L(about.expandingLabel)}</span>
              <ul>
                {about.expanding.map((entry, index) => (
                  <li key={entry.zh} className={`pill pill--glass accent-a${(index % 7) + 1}`}>{L(entry)}</li>
                ))}
              </ul>
            </div>
          </motion.aside>

          <div className="about__main">
            <motion.div
              className="about__bio glass"
              initial={{ opacity: 0, y: 28 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: '-60px' }}
              transition={{ duration: 0.65, ease: EASE, delay: 0.05 }}
            >
              <p className="eyebrow"><i className="eyebrow__dot" aria-hidden="true" />{t.about.bioLabel}</p>
              {about.paragraphs.map((paragraph) => (
                <p key={paragraph.zh} className="about__paragraph">{L(paragraph)}</p>
              ))}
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
                  data-effect={index % 2 === 0 ? 'ripple' : 'slide'}
                  initial={{ opacity: 0, y: 24, scale: 0.97 }}
                  whileInView={{ opacity: 1, y: 0, scale: 1 }}
                  whileHover={{ y: -4 }}
                  viewport={{ once: true, margin: '-40px' }}
                  transition={{ duration: 0.55, ease: EASE, delay: index * 0.05 }}
                  onPointerMove={onSkillMove}
                  onPointerLeave={onSkillLeave}
                  onPointerDown={(e) => onSkillDown(e, skill.id)}
                >
                  <div className="skill-card__top">
                    <span className="skill-card__icon" aria-hidden="true"><SparkleIcon size={19} /></span>
                    <span className="skill-card__index" aria-hidden="true">{skill.index}</span>
                  </div>
                  <p className="mini-label">{L(skill.kicker)}</p>
                  <h3>{L(skill.title)}</h3>
                  <p className="skill-card__desc">{L(skill.desc)}</p>
                  <ul className="tag-row">
                    {skill.tags.map((tag) => <li key={tag}>{tag}</li>)}
                  </ul>
                  {ripple?.id === skill.id && <RippleBurst burst={ripple} />}
                </motion.article>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

