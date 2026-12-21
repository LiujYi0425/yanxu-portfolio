import { useEffect, useRef } from 'react';
import worksJson from '../content/works.json';
import { useI18n } from '../lib/i18n';
import { assetUrl } from '../lib/asset';
import { useScrollLock } from '../lib/hooks';
import { useWorkLink } from '../lib/workLink';
import type { Work, WorksData } from '../types';
import { ArrowLeft, ArrowRight, ArrowUpRight, CloseIcon } from './Icons';

const categories = (worksJson as unknown as WorksData).categories;

interface WorkDialogProps {
  work: Work | null;
  works: Work[];
  onClose: () => void;
  onNavigate: (work: Work) => void;
}

export function WorkDialog({ work, works, onClose, onNavigate }: WorkDialogProps) {
  const { L, t, locale } = useI18n();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const handleLink = useWorkLink();
  const open = work !== null;

  useScrollLock(open);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  useEffect(() => {
    if (open) boxRef.current?.scrollTo({ top: 0 });
  }, [work?.id, open]);

  const index = work ? works.findIndex((item) => item.id === work.id) : -1;
  const prev = index >= 0 ? works[(index - 1 + works.length) % works.length] : null;
  const next = index >= 0 ? works[(index + 1) % works.length] : null;

  const category = work ? categories.find((item) => item.id === work.category) : undefined;
  const categoryLabel = category ? (locale === 'zh' ? category.zh : category.en) : '';

  const close = () => dialogRef.current?.close();

  return (
    <dialog
      ref={dialogRef}
      className={`work-dialog ${work ? `c-${work.color}` : ''}`}
      aria-labelledby="work-dialog-title"
      onClose={onClose}
      onClick={(event) => {
        if (event.target === dialogRef.current) close();
      }}
    >
      {work && (
        <div className="work-dialog-box" ref={boxRef}>
          <button type="button" className="dialog-close" onClick={close} aria-label={t.common.close}>
            <CloseIcon size={22} />
          </button>

          <div className="wd-cover">
            <img
              src={assetUrl(work.cover)}
              alt={L(work.coverAlt)}
              width={1200}
              height={900}
            />
            <div className="wd-cover-bar" aria-hidden="true" />
            <div className="wd-cover-meta">
              <span className="wd-index" aria-hidden="true">
                {work.index}
              </span>
              <span className="wd-cover-cat">
                {categoryLabel} · {work.year}
              </span>
            </div>
          </div>

          <div className="wd-content">
            <p className="eyebrow wd-eyebrow">
              <span>
                {t.works.caseNo} {work.index}
              </span>
              <span className="sep" aria-hidden="true">/</span>
              <span>{categoryLabel}</span>
              <span className="sep" aria-hidden="true">/</span>
              <span>{work.year}</span>
            </p>

            <h2 id="work-dialog-title" className="wd-title">
              {L(work.title)}
              <em>{L(work.subtitle)}</em>
            </h2>

            <p className="wd-summary">{L(work.summary)}</p>

            <dl className="wd-meta">
              <div>
                <dt>{t.works.role}</dt>
                <dd>{L(work.role)}</dd>
              </div>
              <div>
                <dt>{t.works.timeline}</dt>
                <dd>{L(work.timeline)}</dd>
              </div>
            </dl>

            <div className="wd-narrative">
              {[
                { n: '01', title: t.works.challenge, en: t.works.challengeEn, text: L(work.challenge) },
                { n: '02', title: t.works.approach, en: t.works.approachEn, text: L(work.approach) },
                { n: '03', title: t.works.outcome, en: t.works.outcomeEn, text: L(work.outcome) },
              ].map((block) => (
                <section className="wd-block" key={block.n}>
                  <div className="wd-block-head">
                    <span className="wd-block-num">{block.n}</span>
                    <h3>
                      {block.title}
                      <em>{block.en}</em>
                    </h3>
                  </div>
                  <p>{block.text}</p>
                </section>
              ))}
            </div>

            {work.metrics.length > 0 && (
              <div className="wd-metrics">
                <h3 className="wd-label">{t.works.metrics}</h3>
                <ul>
                  {work.metrics.map((metric) => (
                    <li key={L(metric.label)}>
                      <strong>{metric.value}</strong>
                      <span>{L(metric.label)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="wd-stack">
              <h3 className="wd-label">{t.works.tags}</h3>
              <ul className="tag-row">
                {work.tags.map((tag) => (
                  <li key={tag}>{tag}</li>
                ))}
              </ul>
            </div>

            {work.links.length > 0 && (
              <div className="wd-links">
                <h3 className="wd-label">{t.works.links}</h3>
                <div className="wd-link-row">
                  {work.links.map((link) => (
                    <a
                      key={link.url}
                      href={link.url}
                      className={`btn ${link.kind === 'ghost' ? 'btn--line' : 'btn--ink'} btn--md`}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(event) => handleLink(event, link, work.id)}
                    >
                      <span>{L(link.label)}</span>
                      <ArrowUpRight size={16} />
                    </a>
                  ))}
                </div>
                {work.links.some((link) => link.placeholder) && (
                  <p className="wd-links-note">{t.works.linksNote}</p>
                )}
              </div>
            )}

            <nav className="wd-nav" aria-label={t.works.dialogLabel}>
              {prev && (
                <button type="button" className="wd-nav-btn" onClick={() => onNavigate(prev)}>
                  <ArrowLeft size={18} />
                  <span>
                    <small>{t.works.prevWork}</small>
                    <strong>{L(prev.title)}</strong>
                  </span>
                </button>
              )}
              {next && (
                <button
                  type="button"
                  className="wd-nav-btn wd-nav-btn--next"
                  onClick={() => onNavigate(next)}
                >
                  <span>
                    <small>{t.works.nextWork}</small>
                    <strong>{L(next.title)}</strong>
                  </span>
                  <ArrowRight size={18} />
                </button>
              )}
            </nav>
          </div>
        </div>
      )}
    </dialog>
  );
}
