import achievementsJson from '../content/achievements.json';
import { useI18n } from '../lib/i18n';
import type { AchievementsData } from '../types';
import { PlusIcon } from './Icons';
import { SectionHeader } from './SectionHeader';

const data = achievementsJson as unknown as AchievementsData;

export function Honors() {
  const { L, t, locale } = useI18n();
  const { featured, items } = data;

  return (
    <section id="honors" className="section honors section--dark" aria-labelledby="honors-title">
      <div className="honors-ornament" aria-hidden="true">
        <i />
        <i />
        <i />
      </div>
      <div className="container">
        <SectionHeader id="honors" onDark />

        <div className="honors-grid">
          <aside className={`honor-featured c-${featured.color}`} data-reveal>
            <p className="eyebrow honor-featured-eyebrow">
              <span>{t.honors.featured}</span>
              <span className="sep" aria-hidden="true">/</span>
              <span>{t.honors.featuredEn}</span>
            </p>

            <div className="honor-featured-top">
              <span className="honor-featured-year">{featured.year}</span>
              <span className="honor-seal" aria-hidden="true">
                <span>{featured.seal}</span>
                <small>SELECTED</small>
              </span>
            </div>

            <h3 className="honor-featured-title">{L(featured.title)}</h3>
            <p className="honor-featured-org">{L(featured.org)}</p>
            <p className="honor-featured-desc">{L(featured.desc)}</p>

            <ul className="honor-featured-tags">
              {featured.tags.map((tag) => (
                <li key={tag}>{tag}</li>
              ))}
            </ul>

            <span className="honor-coins" aria-hidden="true">
              <i />
              <i />
              <i />
            </span>
          </aside>

          <div className="honors-ledger" data-reveal>
            <div className="ledger-head">
              <h3>{t.honors.ledger}</h3>
              <span lang="en">{t.honors.ledgerEn}</span>
              <i aria-hidden="true" />
            </div>

            <ol className="ledger-list">
              {items.map((item) => (
                <li key={item.id} className={`ledger-item c-${item.color}`}>
                  <details>
                    <summary>
                      <span className="ledger-year">{item.year}</span>
                      <span className="ledger-type">{t.honors.types[item.type]}</span>
                      <span className="ledger-main">
                        <strong>{L(item.title)}</strong>
                        <small>{L(item.org)}</small>
                      </span>
                      <span className="ledger-project">
                        <i aria-hidden="true" />
                        {L(item.project)}
                      </span>
                      <span className="ledger-plus" aria-hidden="true">
                        <PlusIcon size={18} />
                      </span>
                    </summary>
                    <div className="ledger-note">
                      <p>{L(item.note)}</p>
                    </div>
                  </details>
                </li>
              ))}
            </ol>

            <p className="honors-note">
              <span aria-hidden="true">※</span> {t.honors.note}
            </p>
          </div>
        </div>
      </div>
      {locale === 'zh' && (
        <div className="honors-ribbon" aria-hidden="true">
          <span>HONORS · MILESTONES · HONORS · MILESTONES · HONORS · MILESTONES ·</span>
        </div>
      )}
    </section>
  );
}
