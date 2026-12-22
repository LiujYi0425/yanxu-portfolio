import { useEffect, useRef } from 'react';
import { useI18n } from '../lib/i18n';
import { worksData } from '../lib/content';
import { assetUrl } from '../lib/asset';
import { useScrollLock } from '../lib/hooks';
import { useWorkLink } from '../lib/workLink';
import type { Work } from '../types';
import { ArrowLeft, ArrowRight, ArrowUpRight, CloseIcon } from './Icons';
import { BorderBeam } from './BorderBeam';

interface WorkDialogProps {
  work: Work | null;
  works: Work[];
  onClose: () => void;
  onNavigate: (id: string) => void;
}

export function WorkDialog({ work, works, onClose, onNavigate }: WorkDialogProps) {
  const { L, t, locale } = useI18n();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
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
    if (open) bodyRef.current?.scrollTo({ top: 0 });
  }, [work?.id, open]);

  const index = work ? works.findIndex((item) => item.id === work.id) : -1;
  const prev = index >= 0 ? works[(index - 1 + works.length) % works.length] : null;
  const next = index >= 0 ? works[(index + 1) % works.length] : null;
  const category = work ? worksData.categories.find((item) => item.id === work.category) : undefined;
  const categoryLabel = category ? (locale === 'zh' ? category.zh : category.en) : '';
  const close = () => dialogRef.current?.close();

  return (
    <dialog
      ref={dialogRef}
      className={`work-dialog ${work ? `accent-${work.accent}` : ''}`}
      aria-labelledby="work-dialog-title"
      onClose={onClose}
      onClick={(event) => {
        if (event.target === dialogRef.current) close();
      }}
    >
      {work && (
        <div className="work-dialog__panel glass-strong" ref={bodyRef}>
          <BorderBeam size={110} duration={8} colorFrom="var(--ca)" colorTo="var(--cb)" borderWidth={1.5} />
          <button type="button" className="glass-btn dialog-close" onClick={close} aria-label={t.common.close}>
            <CloseIcon size={20} />
          </button>

          <div className="work-dialog__cover">
            <div className="work-dialog__art">
              <img src={assetUrl(work.cover)} alt={L(work.coverAlt)} width={1200} height={900} />
            </div>
            <div className="work-dialog__cover-meta">
              <span className="work-dialog__index" aria-hidden="true">
                {work.index}
              </span>
              <span className="pill pill--glass">
                {categoryLabel} · {work.year}
              </span>
            </div>
          </div>

          <div className="work-dialog__content">
            <p className="eyebrow">
              <i className="eyebrow__dot" aria-hidden="true" />
              {t.works.caseLabel} {work.index} · {categoryLabel}
            </p>

            <h2 id="work-dialog-title" className="work-dialog__title">
              {L(work.title)}
              <em>{L(work.subtitle)}</em>
            </h2>

            <p className="work-dialog__summary">{L(work.summary)}</p>

            <dl className="work-dialog__meta">
              <div>
                <dt>{t.works.role}</dt>
                <dd>{L(work.role)}</dd>
              </div>
              <div>
                <dt>{t.works.timeline}</dt>
                <dd>{L(work.timeline)}</dd>
              </div>
            </dl>

            <div className="case-blocks">
              {[
                { n: '01', title: t.works.challenge, text: L(work.challenge) },
                { n: '02', title: t.works.approach, text: L(work.approach) },
                { n: '03', title: t.works.outcome, text: L(work.outcome) },
              ].map((block) => (
                <section className="case-block" key={block.n}>
                  <div className="case-block__head">
                    <span>{block.n}</span>
                    <h3>{block.title}</h3>
                  </div>
                  <p>{block.text}</p>
                </section>
              ))}
            </div>

            {work.metrics.length > 0 && (
              <div className="work-dialog__metrics">
                <h3 className="mini-label">{t.works.metrics}</h3>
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

            <div className="work-dialog__tags">
              <h3 className="mini-label">{t.works.tags}</h3>
              <ul className="tag-row">
                {work.tags.map((tag) => (
                  <li key={tag}>{tag}</li>
                ))}
              </ul>
            </div>

            {work.links.length > 0 && (
              <div className="work-dialog__links">
                <h3 className="mini-label">{t.works.links}</h3>
                <div className="work-dialog__link-row">
                  {work.links.map((link) => (
                    <a
                      key={link.url}
                      href={link.url}
                      className={`btn ${link.kind === 'ghost' ? 'btn-glass' : 'btn-primary'} btn--md`}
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
                  <p className="work-dialog__links-note">{t.works.linksNote}</p>
                )}
              </div>
            )}

            <nav className="work-dialog__nav" aria-label={t.works.dialogLabel}>
              {prev && (
                <button type="button" className="case-nav glass-pill" onClick={() => onNavigate(prev.id)}>
                  <ArrowLeft size={17} />
                  <span>
                    <small>{t.works.prevWork}</small>
                    <strong>{L(prev.title)}</strong>
                  </span>
                </button>
              )}
              {next && (
                <button
                  type="button"
                  className="case-nav case-nav--next glass-pill"
                  onClick={() => onNavigate(next.id)}
                >
                  <span>
                    <small>{t.works.nextWork}</small>
                    <strong>{L(next.title)}</strong>
                  </span>
                  <ArrowRight size={17} />
                </button>
              )}
            </nav>
          </div>
        </div>
      )}
    </dialog>
  );
}
