import { useEffect, useRef } from 'react';
import NumberFlow from '@number-flow/react';
import { site, useI18n } from '../lib/i18n';
import { achievementsData, assetsData, resumeData, worksData } from '../lib/content';
import { useScrollLock } from '../lib/hooks';
import { goToSection } from '../lib/navigation';
import { ArrowRight, ArrowUpRight, CloseIcon, FlagIcon, LayersIcon, SparkleIcon, TrophyIcon } from './Icons';
import { BorderBeam } from './BorderBeam';

interface OverviewDialogProps {
  open: boolean;
  onClose: () => void;
  onOpenWork: (id: string) => void;
}

export function OverviewDialog({ open, onClose, onOpenWork }: OverviewDialogProps) {
  const { L, t, locale } = useI18n();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const assetCount = assetsData.categories.reduce((sum, category) => sum + category.items.length, 0);
  const honorCount = achievementsData.items.length + 1;
  const numbersLocale = locale === 'zh' ? 'zh-CN' : 'en-US';

  const journeyItems = [
    ...resumeData.experiences.map((item, i) => ({
      id: `exp-${i}`,
      index: String(i + 1).padStart(2, '0'),
      accent: item.accent,
      title: L(item.role),
      subtitle: L(item.org),
    })),
    ...resumeData.education.map((item, i) => ({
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
    { key: 'works', value: worksData.items.length, label: t.overview.works, accent: 'a1', icon: <LayersIcon size={18} /> },
    { key: 'honors', value: honorCount, label: t.overview.honors, accent: 'a2', icon: <TrophyIcon size={18} /> },
    { key: 'skills', value: site.about.skills.length, label: t.overview.skills, accent: 'a3', icon: <SparkleIcon size={18} /> },
    { key: 'vault', value: assetCount, label: t.overview.vault, accent: 'a4', icon: <FlagIcon size={18} /> },
  ];

  return (
    <dialog
      ref={dialogRef}
      className="drawer overview-dialog"
      aria-labelledby="overview-title"
      onClose={onClose}
      onClick={(event) => {
        if (event.target === dialogRef.current) close();
      }}
    >
      {open && (
        <div className="drawer-panel glass-strong overview-panel">
          <BorderBeam size={110} duration={11} colorFrom="var(--g1a)" colorTo="var(--g4a)" borderWidth={1.5} />
          <div className="overview__head">
            <div>
              <p className="eyebrow">
                <i className="eyebrow__dot" aria-hidden="true" />
                {t.overview.eyebrow}
                <span className="glyph-tag" lang="zh-Hans" aria-hidden="true">{t.accents.note}</span>
              </p>
              <h2 id="overview-title">{t.overview.title}</h2>
              <p className="overview__sub">{t.overview.subtitle}</p>
            </div>
            <button type="button" className="icon-btn overview__close" onClick={close} aria-label={t.overview.close}>
              <CloseIcon size={20} />
            </button>
          </div>

          <div className="overview__stats">
            {stats.map((stat) => (
              <div key={stat.key} className={`ov-stat glass accent-${stat.accent}`}>
                <span className="ov-stat__icon">{stat.icon}</span>
                <strong><NumberFlow value={stat.value} locales={numbersLocale} /></strong>
                <span className="ov-stat__label">{stat.label}</span>
              </div>
            ))}
          </div>

          <div className="overview__grid">
            <section className="ov-col" aria-label={t.overview.works}>
              <h3><span>{t.overview.works}</span><em>{worksData.items.length}</em></h3>
              <ul>
                {worksData.items.map((work) => (
                  <li key={work.id} className={`accent-${work.accent}`}>
                    <button type="button" className="ov-row" onClick={() => openCase(work.id)}>
                      <span className="ov-row__index">{work.index}</span>
                      <span className="ov-row__text"><strong>{L(work.title)}</strong><small>{L(work.subtitle)}</small></span>
                      <ArrowUpRight size={14} />
                    </button>
                  </li>
                ))}
              </ul>
            </section>

            <section className="ov-col" aria-label={t.overview.honors}>
              <h3><span>{t.overview.honors}</span><em>{honorCount}</em></h3>
              <ul>
                <li className={`accent-${achievementsData.featured.accent}`}>
                  <button type="button" className="ov-row" onClick={() => jump('honors')}>
                    <span className="ov-row__index">★</span>
                    <span className="ov-row__text"><strong>{L(achievementsData.featured.title)}</strong><small>{t.overview.featured}</small></span>
                    <ArrowRight size={14} />
                  </button>
                </li>
                {achievementsData.items.map((item) => (
                  <li key={item.id} className={`accent-${item.accent}`}>
                    <button type="button" className="ov-row" onClick={() => jump('honors')}>
                      <span className="ov-row__index">{t.honors.types[item.type]}</span>
                      <span className="ov-row__text"><strong>{L(item.title)}</strong><small>{L(item.org)}</small></span>
                      <ArrowRight size={14} />
                    </button>
                  </li>
                ))}
              </ul>
            </section>

            <section className="ov-col" aria-label={t.overview.skills}>
              <h3><span>{t.overview.skills}</span><em>{site.about.skills.length}</em></h3>
              <ul>
                {site.about.skills.map((skill) => (
                  <li key={skill.id} className={`accent-${skill.accent}`}>
                    <button type="button" className="ov-row" onClick={() => jump('about')}>
                      <span className="ov-row__index">{skill.index}</span>
                      <span className="ov-row__text"><strong>{L(skill.title)}</strong><small>{L(skill.kicker)}</small></span>
                      <ArrowRight size={14} />
                    </button>
                  </li>
                ))}
              </ul>
              <h3 className="ov-col__sub"><span>{t.overview.journey}</span><em>{journeyItems.length}</em></h3>
              <ul>
                {journeyItems.map((item) => (
                  <li key={item.id} className={`accent-${item.accent}`}>
                    <button type="button" className="ov-row" onClick={() => jump('journey')}>
                      <span className="ov-row__index">{item.index}</span>
                      <span className="ov-row__text"><strong>{item.title}</strong><small>{item.subtitle}</small></span>
                      <ArrowRight size={14} />
                    </button>
                  </li>
                ))}
              </ul>
            </section>

            <section className="ov-col" aria-label={t.overview.vault}>
              <h3><span>{t.overview.vault}</span><em>{assetCount}</em></h3>
              <ul>
                {assetsData.categories.flatMap((category) =>
                  category.items.map((asset) => (
                    <li key={asset.id} className={`accent-${category.accent}`}>
                      <button type="button" className="ov-row" onClick={() => jump('vault')}>
                        <span className="ov-row__index">{L({ zh: category.title.zh.slice(0, 2), en: category.title.en.slice(0, 4) })}</span>
                        <span className="ov-row__text"><strong>{L(asset.title)}</strong><small>{L(asset.medium)}</small></span>
                        <ArrowRight size={14} />
                      </button>
                    </li>
                  )),
                )}
              </ul>
            </section>
          </div>

          <div className="overview__foot">
            <p>{t.overview.jumpHint}</p>
            <button type="button" className="btn btn-primary btn--md" onClick={() => jump('contact')}>
              <span>{t.overview.contactCta}</span>
              <ArrowUpRight size={15} />
            </button>
          </div>
        </div>
      )}
    </dialog>
  );
}
