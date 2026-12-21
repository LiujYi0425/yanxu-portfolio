import { useMemo, useState } from 'react';
import assetsJson from '../content/assets.json';
import { useI18n } from '../lib/i18n';
import { assetUrl } from '../lib/asset';
import { track } from '../lib/analytics';
import type { ArchiveAsset, AssetCategory, AssetsData } from '../types';
import { PlayIcon } from './Icons';
import { SectionHeader } from './SectionHeader';
import { AssetDialog } from './AssetDialog';

const assets = assetsJson as unknown as AssetsData;

interface Preview {
  categoryId: string;
  assetId: string;
}

export function Archive() {
  const { L, t, locale } = useI18n();
  const [openIds, setOpenIds] = useState<Set<string>>(
    () => new Set(assets.categories.length ? [assets.categories[0].id] : []),
  );
  const [preview, setPreview] = useState<Preview | null>(null);

  const allIds = useMemo(() => assets.categories.map((category) => category.id), []);

  const toggle = (id: string) => {
    setOpenIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
    track('archive_group_toggle', { id });
  };

  const openAsset = (categoryId: string, asset: ArchiveAsset) => {
    track('archive_open', { id: asset.id, kind: asset.kind });
    setPreview({ categoryId, assetId: asset.id });
  };

  const previewCategory: AssetCategory | undefined = preview
    ? assets.categories.find((category) => category.id === preview.categoryId)
    : undefined;

  return (
    <section id="archive" className="section archive" aria-labelledby="archive-title">
      <div className="container">
        <SectionHeader id="archive" />

        <div className="archive-toolbar" data-reveal>
          <p className="archive-intro">{L(assets.intro)}</p>
          <div className="archive-actions">
            <button type="button" className="text-btn" onClick={() => setOpenIds(new Set(allIds))}>
              {t.archive.expandAll}
            </button>
            <span aria-hidden="true">/</span>
            <button type="button" className="text-btn" onClick={() => setOpenIds(new Set())}>
              {t.archive.collapseAll}
            </button>
          </div>
        </div>

        <div className="archive-groups">
          {assets.categories.map((category) => {
            const isOpen = openIds.has(category.id);
            return (
              <section
                key={category.id}
                className={`archive-group c-${category.color} ${isOpen ? 'is-open' : ''}`}
                data-reveal
              >
                <h3 className="archive-group-heading">
                  <button
                    type="button"
                    className="archive-trigger"
                    id={`archive-trigger-${category.id}`}
                    aria-expanded={isOpen}
                    aria-controls={`archive-panel-${category.id}`}
                    onClick={() => toggle(category.id)}
                  >
                    <span className="archive-glyph" aria-hidden="true">
                      {category.glyph}
                    </span>
                    <span className="archive-heading-text">
                      <span className="archive-title">{L(category.title)}</span>
                      <span className="archive-sub">{L(category.subtitle)}</span>
                    </span>
                    <span className="archive-count">
                      <strong>{String(category.items.length).padStart(2, '0')}</strong>
                      <small>{t.archive.items}</small>
                    </span>
                    <span className="archive-plus" aria-hidden="true">
                      <i />
                      <i />
                    </span>
                  </button>
                </h3>

                <div
                  className="archive-panel"
                  id={`archive-panel-${category.id}`}
                  role="region"
                  aria-labelledby={`archive-trigger-${category.id}`}
                  inert={!isOpen ? true : undefined}
                >
                  <div className="archive-panel-inner">
                    <ul className={`asset-grid asset-grid--${category.id}`}>
                      {category.items.map((asset) => (
                        <li key={asset.id} className="asset-item">
                          <button
                            type="button"
                            className="asset-tile"
                            onClick={() => openAsset(category.id, asset)}
                            aria-label={`${t.archive.openAsset}: ${L(asset.title)}`}
                          >
                            <span className="asset-frame" style={{ aspectRatio: category.ratio }}>
                              <img
                                src={assetUrl(
                                  asset.kind === 'video' ? (asset.poster ?? asset.src) : asset.src,
                                )}
                                alt={asset.alt ? L(asset.alt) : ''}
                                loading="lazy"
                                decoding="async"
                              />
                              {asset.kind === 'video' && (
                                <>
                                  <span className="asset-play" aria-hidden="true">
                                    <PlayIcon size={22} />
                                  </span>
                                  {asset.duration && (
                                    <span className="asset-duration">{asset.duration}</span>
                                  )}
                                </>
                              )}
                              <span className="asset-frame-tint" aria-hidden="true" />
                            </span>
                            <span className="asset-info">
                              <span className="asset-name">
                                {L(asset.title)}
                                <span className="asset-year">{asset.year}</span>
                              </span>
                              <span className="asset-sub">{L(asset.medium)}</span>
                            </span>
                            {asset.palette && (
                              <span className="asset-palette" aria-hidden="true">
                                {asset.palette.map((hex) => (
                                  <i key={hex} style={{ background: hex }} />
                                ))}
                              </span>
                            )}
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </section>
            );
          })}
        </div>

        <p className="archive-footnote">
          <span aria-hidden="true">※</span>{' '}
          {locale === 'zh'
            ? '点击任一资产可放大预览；方向键可前后翻阅，Esc 关闭。'
            : 'Select any asset to preview it large; use arrow keys to move between items and Esc to close.'}
        </p>
      </div>

      <AssetDialog
        category={previewCategory ?? null}
        assetId={preview?.assetId ?? null}
        onNavigate={(assetId) =>
          setPreview((prev) => (prev ? { ...prev, assetId } : prev))
        }
        onClose={() => setPreview(null)}
      />
    </section>
  );
}
