import { useEffect, useRef } from 'react';
import NumberFlow from '@number-flow/react';
import siteJson from '../content/site.json';
import worksJson from '../content/works.json';
import achievementsJson from '../content/achievements.json';
import assetsJson from '../content/assets.json';
import resumeJson from '../content/resume.json';
import { useI18n } from '../lib/i18n';
import { useScrollLock } from '../lib/hooks';
import { goToSection } from '../lib/navigation';
import type { AchievementsData, AssetsData, ResumeData, SiteData, WorksData } from '../types';
import { ArrowRight, ArrowUpRight, CloseIcon, FlagIcon, LayersIcon, SparkleIcon, TrophyIcon } from './Icons';
import { BorderBeam } from './BorderBeam';

const site = siteJson as unknown as SiteData;
const works = worksJson as unknown as WorksData;
const achievements = achievementsJson as unknown as AchievementsData;
const assets = assetsJson as unknown as AssetsData;
const resume = resumeJson as unknown as ResumeData;

interface OverviewDialogProps {
  open: boolean;
  onClose: () => void;
  onOpenWork: (id: string) => void;
}

/** One-click, all-in-one index — every work, honor, skill, role and asset in one glass view. */
export function OverviewDialog({ open, onClose, onOpenWork }: OverviewDialogProps) {
  const { L, t, locale } = useI18n();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const assetCount = assets.categories.reduce((sum, category) => sum + category.items.length, 0);
  const honorCount = achievements.items.length + 1;
  const resumeCount = resume.experiences.length + resume.education.length;
  const numbersLocale = locale === 'zh' ? 'zh-CN' : 'en-US';
  const journeyItems = [
    ...resume.experiences.map((item, i) => ({
      id: `exp-${i}`,
      index: String(i + 1).padStart(2, '0'),
      accent: item.accent,
      title: L(item.role),
      subtitle: L(item.org),
    })),
    ...resume.education.map((item, i) => ({
      id: `edu-${i}`,
      index: `E${i + 1}`,
      accent: item.accent,
      title: L(item.title),
      subtitle: L(item.org),
    })),
  ];

  useScrollLock(open);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  const jump = (id: string) => {
    dialogRef.current?.close();
    window.setTimeout(() => goToSection(id), 90);
  };

  const openCase = (id: string) => {
    dialogRef.current?.close();
    window.setTimeout(() => onOpenWork(id), 100);
  };

  const close = () => dialogRef.current?.close();

  const stats = [
    { key: 'works', value: works.items.length, label: t.overview.works, accent: 'a1', icon: <LayersIcon size={18} /> },
    { key: 'honors', value: honorCount, label: t.overview.honors, accent: 'a2', icon: <TrophyIcon size={18} /> },
    { key: 'skills', value: site.about.skills.length, label: t.overview.skills, accent: 'a3', icon: <SparkleIcon size={18} /> },
    { key: 'vault', value: assetCount, label: t.overview.vault, accent: 'a4', icon: <FlagIcon size={18} /> },
  ];

  return (
    <dialog
      ref={dialogRef}
      className="overview-dialog"
      aria-labelledby="overview-title"
      onClose={onClose}
      onClick={(event) => {
        if (event.target === dialogRef.current) close();
      }}
    >
      {open && (
        <div className="overview glass-strong">
          <BorderBeam size={110} duration={9} colorFrom="var(--g1a)" colorTo="var(--g3a)" borderWidth={1.5} />
          <div className="overview__head">
            <div>
              <p className="eyebrow">
                <i className="eyebrow__dot" aria-hidden="true" />
                {t.overview.eyebrow}
              </p>
              <h2 id="overview-title">{t.overview.title}</h2>
              <p className="overview__sub">{t.overview.subtitle}</p>
            </div>
            <button type="button" className="glass-btn overview__close" onClick={close} aria-label={t.overview.close}>
              <CloseIcon size={21} />
            </button>
          </div>

          <div className="overview__stats">
            {stats.map((stat) => (
              <div key={stat.key} className={`ov-stat glass accent-${stat.accent}`}>
                <span className="ov-stat__icon">{stat.icon}</span>
                <strong>
                  <NumberFlow value={stat.value} locales={numbersLocale} />
                </strong>
                <span className="ov-stat__label">{stat.label}</span>
              </div>
            ))}
          </div>

          <div className="overview__grid">
            <section className="ov-col" aria-label={t.overview.works}>
              <h3>
                <span>{t.overview.works}</span>
                <em>{works.items.length}</em>
              </h3>
              <ul>
                {works.items.map((work) => (
                  <li key={work.id} className={`accent-${work.accent}`}>
                    <button type="button" className="ov-row" onClick={() => openCase(work.id)}>
                      <span className="ov-row__index">{work.index}</span>
                      <span className="ov-row__text">
                        <strong>{L(work.title)}</strong>
                        <small>{L(work.subtitle)}</small>
                      </span>
                      <ArrowUpRight size={15} />
                    </button>
                  </li>
                ))}
              </ul>
            </section>

            <section className="ov-col" aria-label={t.overview.honors}>
              <h3>
                <span>{t.overview.honors}</span>
                <em>{honorCount}</em>
              </h3>
              <ul>
                <li className={`accent-${achievements.featured.accent}`}>
                  <button type="button" className="ov-row" onClick={() => jump('honors')}>
                    <span className="ov-row__index">★</span>
                    <span className="ov-row__text">
                      <strong>{L(achievements.featured.title)}</strong>
                      <small>
                        {t.overview.featured} · {L(achievements.featured.org)}
                      </small>
                    </span>
                    <ArrowRight size={15} />
                  </button>
                </li>
                {achievements.items.map((item) => (
                  <li key={item.id} className={`accent-${item.accent}`}>
                    <button type="button" className="ov-row" onClick={() => jump('honors')}>
                      <span className="ov-row__index">{t.honors.types[item.type]}</span>
                      <span className="ov-row__text">
                        <strong>{L(item.title)}</strong>
                        <small>{L(item.org)}</small>
                      </span>
                      <ArrowRight size={15} />
                    </button>
                  </li>
                ))}
              </ul>
            </section>

            <section className="ov-col" aria-label={`${t.overview.skills} & ${t.overview.journey}`}>
              <h3>
                <span>{t.overview.skills}</span>
                <em>{site.about.skills.length}</em>
              </h3>
              <ul>
                {site.about.skills.map((skill) => (
                  <li key={skill.id} className={`accent-${skill.accent}`}>
                    <button type="button" className="ov-row" onClick={() => jump('about')}>
                      <span className="ov-row__index">{skill.index}</span>
                      <span className="ov-row__text">
                        <strong>{L(skill.title)}</strong>
                        <small>{L(skill.kicker)}</small>
                      </span>
                      <ArrowRight size={15} />
                    </button>
                  </li>
                ))}
              </ul>
              <h3 className="ov-col__sub">
                <span>{t.overview.journey}</span>
                <em>{resumeCount}</em>
              </h3>
              <ul>
                {journeyItems.map((item) => (
                  <li key={item.id} className={`accent-${item.accent}`}>
                    <button type="button" className="ov-row" onClick={() => jump('journey')}>
                      <span className="ov-row__index">{item.index}</span>
                      <span className="ov-row__text">
                        <strong>{item.title}</strong>
                        <small>{item.subtitle}</small>
                      </span>
                      <ArrowRight size={15} />
                    </button>
                  </li>
                ))}
              </ul>
            </section>

            <section className="ov-col" aria-label={t.overview.vault}>
              <h3>
                <span>{t.overview.vault}</span>
                <em>{assetCount}</em>
              </h3>
              <ul>
                {assets.categories.flatMap((category) =>
                  category.items.map((asset) => (
                    <li key={asset.id} className={`accent-${category.accent}`}>
                      <button type="button" className="ov-row" onClick={() => jump('vault')}>
                        <span className="ov-row__index">{L(category.title).slice(0, 2)}</span>
                        <span className="ov-row__text">
                          <strong>{L(asset.title)}</strong>
                          <small>{L(asset.medium)}</small>
                        </span>
                        <ArrowRight size={15} />
                      </button>
                    </li>
                  )),
                )}
              </ul>
            </section>
          </div>

          <div className="overview__foot">
            <span className="overview__note">{t.overview.footerNote}</span>
            <button type="button" className="btn btn-primary btn--sm" onClick={() => jump('contact')}>
              {t.overview.contactCta}
              <ArrowUpRight size={15} />
            </button>
          </div>
        </div>
      )}
    </dialog>
  );
}
