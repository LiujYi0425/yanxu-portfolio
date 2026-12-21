import { site, useI18n } from '../lib/i18n';

type SectionId = 'preface' | 'works' | 'honors' | 'vitae' | 'archive' | 'contact';

export function SectionHeader({ id, onDark = false }: { id: SectionId; onDark?: boolean }) {
  const { t, locale } = useI18n();
  const nav = site.nav.find((item) => item.id === id);
  const section = t.sections[id];
  if (!nav) return null;
  const lead = 'lead' in section ? section.lead : undefined;

  return (
    <header className={`section-header c-${nav.color} ${onDark ? 'section-header--dark' : ''}`} data-reveal>
      <div className="section-topline">
        <span className="section-num" aria-hidden="true">
          {nav.num}
        </span>
        <span className="section-chapter">{section.chapter}</span>
        <span className="section-rule" aria-hidden="true" />
        <span className="section-meta">{section.meta}</span>
      </div>
      <div className="section-title-row">
        <h2 id={`${id}-title`} className="section-title">
          {section.title}
          {locale === 'zh' && (
            <em className="section-latin" lang="en">
              {section.latin}
            </em>
          )}
        </h2>
        <span className="section-regmark" aria-hidden="true">
          <i />
          <i />
        </span>
      </div>
      {lead && <p className="section-lead">{lead}</p>}
    </header>
  );
}
