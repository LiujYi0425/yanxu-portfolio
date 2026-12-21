import { useEffect, useRef, useState } from 'react';
import { useI18n } from '../lib/i18n';
import { assetUrl } from '../lib/asset';
import { usePrefersReducedMotion, useScrollLock } from '../lib/hooks';
import type { AssetCategory } from '../types';
import { ArrowLeft, ArrowRight, CloseIcon } from './Icons';

interface AssetDialogProps {
  category: AssetCategory | null;
  assetId: string | null;
  onNavigate: (assetId: string) => void;
  onClose: () => void;
}

export function AssetDialog({ category, assetId, onNavigate, onClose }: AssetDialogProps) {
  const { L, t } = useI18n();
  const reduced = usePrefersReducedMotion();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [failedVideoId, setFailedVideoId] = useState<string | null>(null);

  const items = category?.items ?? [];
  const index = assetId ? items.findIndex((item) => item.id === assetId) : -1;
  const asset = index >= 0 ? items[index] : undefined;
  const open = Boolean(category && asset);
  const videoFailed = asset ? failedVideoId === asset.id : false;

  useScrollLock(open);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  const go = (delta: number) => {
    if (items.length < 2 || index < 0) return;
    const nextIndex = (index + delta + items.length) % items.length;
    onNavigate(items[nextIndex].id);
  };

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === 'VIDEO' || tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        go(-1);
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        go(1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const close = () => dialogRef.current?.close();
  const pad = (value: number) => String(value).padStart(2, '0');

  return (
    <dialog
      ref={dialogRef}
      className={`asset-dialog ${category ? `c-${category.color}` : ''}`}
      aria-labelledby="asset-dialog-title"
      onClose={onClose}
      onClick={(event) => {
        if (event.target === dialogRef.current) close();
      }}
    >
      {category && asset && (
        <div className="asset-dialog-box">
          <button type="button" className="dialog-close asset-close" onClick={close} aria-label={t.common.close}>
            <CloseIcon size={22} />
          </button>

          <div className="asset-stage">
            <div className="asset-stage-inner">
              {asset.kind === 'video' ? (
                asset.src && !videoFailed ? (
                  <video
                    key={asset.id}
                    controls
                    autoPlay={!reduced}
                    muted
                    loop
                    playsInline
                    preload="metadata"
                    poster={asset.poster ? assetUrl(asset.poster) : undefined}
                    onError={() => setFailedVideoId(asset.id)}
                    aria-label={L(asset.title)}
                  >
                    <source src={assetUrl(asset.src)} type="video/mp4" />
                  </video>
                ) : (
                  <div className="asset-video-missing">
                    <img
                      src={assetUrl(asset.poster ?? asset.src)}
                      alt={asset.alt ? L(asset.alt) : L(asset.title)}
                    />
                    <p>{t.archive.videoFallback}</p>
                  </div>
                )
              ) : (
                <img
                  className={`asset-full ${asset.kind === 'ip' ? 'asset-full--ip' : ''}`}
                  src={assetUrl(asset.src)}
                  alt={asset.alt ? L(asset.alt) : L(asset.title)}
                />
              )}
            </div>

            {items.length > 1 && (
              <div className="asset-arrows">
                <button type="button" className="asset-arrow" onClick={() => go(-1)} aria-label={t.archive.prevAsset}>
                  <ArrowLeft size={20} />
                </button>
                <button type="button" className="asset-arrow" onClick={() => go(1)} aria-label={t.archive.nextAsset}>
                  <ArrowRight size={20} />
                </button>
              </div>
            )}
          </div>

          <aside className="asset-details">
            <p className="eyebrow asset-eyebrow">
              <span>{L(category.title)}</span>
              <span className="sep" aria-hidden="true">/</span>
              <span>
                {pad(index + 1)} — {pad(items.length)}
              </span>
            </p>

            <h2 id="asset-dialog-title" className="asset-title">
              {L(asset.title)}
            </h2>

            <dl className="asset-meta">
              <div>
                <dt>{t.archive.meta.medium}</dt>
                <dd>{L(asset.medium)}</dd>
              </div>
              <div>
                <dt>{t.archive.meta.year}</dt>
                <dd>{asset.year}</dd>
              </div>
              <div>
                <dt>{t.archive.meta.size}</dt>
                <dd>{asset.size}</dd>
              </div>
              {asset.duration && (
                <div>
                  <dt>{t.archive.meta.duration}</dt>
                  <dd>{asset.duration}</dd>
                </div>
              )}
            </dl>

            {asset.palette && (
              <div className="asset-swatches">
                <span className="asset-label">{t.archive.meta.palette}</span>
                <ul>
                  {asset.palette.map((hex) => (
                    <li key={hex}>
                      <i style={{ background: hex }} aria-hidden="true" />
                      <code>{hex}</code>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="asset-note-block">
              <span className="asset-label">{t.archive.meta.note}</span>
              <p className="asset-note">{L(asset.note)}</p>
            </div>

            {asset.kind === 'video' && <p className="asset-video-tip">{t.archive.videoTip}</p>}

            <ul className="tag-row asset-tags" aria-label={t.archive.meta.tags}>
              {asset.tags.map((tag) => (
                <li key={tag}>{tag}</li>
              ))}
            </ul>

            {items.length > 1 && (
              <div className="asset-pager">
                <button type="button" className="asset-pager-btn" onClick={() => go(-1)}>
                  <ArrowLeft size={16} />
                  <span>{t.archive.prevAsset}</span>
                </button>
                <span className="asset-pager-count" aria-hidden="true">
                  {pad(index + 1)} / {pad(items.length)}
                </span>
                <button type="button" className="asset-pager-btn asset-pager-btn--next" onClick={() => go(1)}>
                  <span>{t.archive.nextAsset}</span>
                  <ArrowRight size={16} />
                </button>
              </div>
            )}
          </aside>
        </div>
      )}
    </dialog>
  );
}
