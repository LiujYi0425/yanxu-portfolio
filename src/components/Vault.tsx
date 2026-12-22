import { useState, type PointerEvent } from 'react';
import { motion } from 'motion/react';
import { assetsData } from '../lib/content';
import { useI18n } from '../lib/i18n';
import { assetUrl } from '../lib/asset';
import { track } from '../lib/analytics';
import { applyPointer, resetPointer } from '../lib/pointer';
import { ArrowRight, PlayIcon } from './Icons';
import { SectionHeading } from './SectionHeading';
import { AssetDialog } from './AssetDialog';

interface Preview {
  categoryId: string;
  assetId: string;
}

const EASE = [0.16, 1, 0.3, 1] as const;

export function Vault() {
  const { L, t } = useI18n();
  const [preview, setPreview] = useState<Preview | null>(null);
  const total = assetsData.categories.reduce((sum, category) => sum + category.items.length, 0);
  const previewCategory = preview
    ? assetsData.categories.find((category) => category.id === preview.categoryId) ?? null
    : null;

  const pointer = (event: PointerEvent<HTMLElement>) => applyPointer(event.currentTarget, event, 8);
  const leave = (event: PointerEvent<HTMLElement>) => resetPointer(event.currentTarget);

  return (
    <section id="vault" className="section vault" aria-labelledby="vault-title">
      <div className="container">
        <SectionHeading
          id="vault"
          eyebrow={t.vault.eyebrow}
          zh={t.accents.vault}
          title={t.vault.title}
          lead={L(assetsData.intro)}
          aside={
            <span className="count-pill glass-pill">
              <strong>{String(total).padStart(2, '0')}</strong> {t.vault.items}
            </span>
          }
        />

        <div className="vault-groups">
          {assetsData.categories.map((category) => (
            <motion.section
              key={category.id}
              className={`vault-group accent-${category.accent}`}
              initial={{ opacity: 0, y: 24 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: '-55px' }}
              transition={{ duration: 0.6, ease: EASE }}
              aria-labelledby={`vault-cat-${category.id}`}
            >
              <header className="vault-group__head">
                <span className="vault-group__index" aria-hidden="true">{category.index}</span>
                <div className="vault-group__text">
                  <h3 id={`vault-cat-${category.id}`}>
                    {L(category.title)}
                    <span className="count-pill glass-pill">{String(category.items.length).padStart(2, '0')} {t.vault.items}</span>
                  </h3>
                  <p>{L(category.subtitle)}</p>
                </div>
                <i className="vault-group__rule" aria-hidden="true" />
              </header>

              <ul className={`asset-grid asset-grid--${category.id}`}>
                {category.items.map((asset, index) => (
                  <motion.li
                    key={asset.id}
                    className="asset-item"
                    initial={{ opacity: 0, y: 22, scale: 0.97 }}
                    whileInView={{ opacity: 1, y: 0, scale: 1 }}
                    viewport={{ once: true, margin: '-35px' }}
                    transition={{ duration: 0.5, ease: EASE, delay: index * 0.055 }}
                  >
                    <button
                      type="button"
                      className={`asset-card glass accent-${category.accent}`}
                      onClick={() => {
                        track('asset_open', { id: asset.id, kind: asset.kind });
                        setPreview({ categoryId: category.id, assetId: asset.id });
                      }}
                      onPointerMove={pointer}
                      onPointerLeave={leave}
                      aria-label={`${t.vault.openAsset}: ${L(asset.title)}`}
                    >
                      <span className="asset-card__frame" style={{ aspectRatio: category.ratio }}>
                        <img
                          src={assetUrl(asset.kind === 'video' ? asset.poster ?? asset.src : asset.src)}
                          alt={L(asset.alt)}
                          loading="lazy"
                          decoding="async"
                        />
                        <span className="asset-card__tint" aria-hidden="true" />
                        <span className="asset-card__type pill pill--glass">{L(category.title)}</span>
                        {asset.kind === 'video' && (
                          <>
                            <span className="asset-card__play" aria-hidden="true"><PlayIcon size={22} /></span>
                            {asset.duration && <span className="asset-card__duration">{asset.duration}</span>}
                          </>
                        )}
                        {asset.palette && (
                          <span className="asset-card__palette" aria-hidden="true">
                            {asset.palette.map((hex) => <i key={hex} style={{ background: hex }} />)}
                          </span>
                        )}
                      </span>
                      <span className="asset-card__body">
                        <strong>{L(asset.title)}</strong>
                        <small>{L(asset.medium)} <i aria-hidden="true">·</i> {asset.year}</small>
                        <span className="asset-card__open" aria-hidden="true">
                          {t.vault.openAsset}
                          <ArrowRight size={13} />
                        </span>
                      </span>
                    </button>
                  </motion.li>
                ))}
              </ul>
            </motion.section>
          ))}
        </div>
      </div>

      <AssetDialog
        category={previewCategory}
        assetId={preview?.assetId ?? null}
        onNavigate={(assetId) => setPreview((prev) => (prev ? { ...prev, assetId } : prev))}
        onClose={() => setPreview(null)}
      />
    </section>
  );
}
