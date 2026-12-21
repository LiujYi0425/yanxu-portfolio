import { useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { site, useI18n } from '../lib/i18n';
import { assetUrl } from '../lib/asset';
import { SectionHeader } from './SectionHeader';

export function Preface() {
  const { L, t, locale } = useI18n();
  const { preface } = site;
  const items = preface.practice.items;
  const [activeKey, setActiveKey] = useState(items.find((item) => item.key === 'craft')?.key ?? items[0].key);
  const active = items.find((item) => item.key === activeKey) ?? items[0];
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const onTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const delta: Record<string, number> = {
      ArrowDown: 1,
      ArrowRight: 1,
      ArrowUp: -1,
      ArrowLeft: -1,
    };
    if (!(event.key in delta)) return;
    event.preventDefault();
    const next = (index + delta[event.key] + items.length) % items.length;
    setActiveKey(items[next].key);
    tabRefs.current[next]?.focus();
  };

  return (
    <section id="preface" className="section preface" aria-labelledby="preface-title">
      <div className="container">
        <SectionHeader id="preface" />

        <div className="preface-grid">
          <aside className="preface-side" data-reveal>
            <figure className="preface-plate">
              <div className="plate-frame">
                <img
                  src={assetUrl(preface.plate.src)}
                  alt={L(preface.plate.alt)}
                  width={900}
                  height={1200}
                  loading="lazy"
                />
                <span className="plate-corner plate-corner--tl" aria-hidden="true" />
                <span className="plate-corner plate-corner--br" aria-hidden="true" />
                <blockquote className="plate-quote">
                  <span aria-hidden="true">“</span>
                  {L(preface.plate.quote)}
                </blockquote>
              </div>
              <figcaption>
                <span>FIG. 02</span>
                <span>{L(preface.plate.caption)}</span>
              </figcaption>
            </figure>

            <div className="preface-marginalia" aria-hidden="true">
              <span>NOTES FROM THE STUDIO</span>
              <i />
              <span>HANGZHOU · 2026</span>
            </div>
          </aside>

          <div className="preface-main">
            <h3 className="preface-headline" data-reveal>
              {L(preface.headline)}
            </h3>
            <p className="preface-lead" data-reveal>
              {L(preface.lead)}
            </p>
            <div className="preface-body" data-reveal>
              {preface.body.map((paragraph) => (
                <p key={paragraph.zh}>{L(paragraph)}</p>
              ))}
            </div>

            <div className="practice" data-reveal>
              <div className="practice-head">
                <div>
                  <h3 className="practice-title">
                    {L(preface.practice.title)}
                    <em lang="en">{locale === 'zh' ? 'Six Disciplines' : '新六艺'}</em>
                  </h3>
                  <p className="practice-intro">{L(preface.practice.intro)}</p>
                </div>
                <p className="practice-hint">{t.preface.practiceHint}</p>
              </div>

              <div className="practice-grid">
                <div
                  className="practice-list"
                  role="tablist"
                  aria-label={t.preface.practiceListLabel}
                  aria-orientation="vertical"
                >
                  {items.map((item, index) => {
                    const selected = item.key === active.key;
                    return (
                      <button
                        key={item.key}
                        ref={(node) => {
                          tabRefs.current[index] = node;
                        }}
                        type="button"
                        role="tab"
                        id={`practice-tab-${item.key}`}
                        aria-selected={selected}
                        aria-controls="practice-panel"
                        tabIndex={selected ? 0 : -1}
                        className={`practice-tab c-${item.color} ${selected ? 'is-active' : ''}`}
                        style={{ '--level': `${item.level}%`, '--i': index } as CSSProperties}
                        onClick={() => setActiveKey(item.key)}
                        onKeyDown={(event) => onTabKeyDown(event, index)}
                      >
                        <span className="practice-glyph" aria-hidden="true">
                          {item.glyph}
                        </span>
                        <span className="practice-tab-text">
                          <strong>{L(item.title)}</strong>
                          <small>
                            {item.key.toUpperCase()} · {String(item.level).padStart(2, '0')}
                          </small>
                        </span>
                        <span className="practice-tab-num" aria-hidden="true">
                          {String(item.level).padStart(2, '0')}
                        </span>
                        <span className="practice-tab-bar" aria-hidden="true">
                          <i />
                        </span>
                      </button>
                    );
                  })}
                </div>

                <div
                  className={`practice-panel c-${active.color}`}
                  id="practice-panel"
                  role="tabpanel"
                  aria-labelledby={`practice-tab-${active.key}`}
                  aria-label={t.preface.practicePanelLabel}
                >
                  <div className="practice-panel-inner" key={active.key}>
                    <span className="practice-watermark" aria-hidden="true">
                      {active.glyph}
                    </span>
                    <p className="practice-panel-kicker">
                      <span>{active.glyph}</span>
                      {L(active.name)} — {L(active.title)}
                    </p>
                    <p className="practice-panel-desc">{L(active.desc)}</p>

                    <div className="practice-meter">
                      <div className="practice-meter-head">
                        <span>{t.preface.level}</span>
                        <strong>{active.level}%</strong>
                      </div>
                      <div
                        className="practice-meter-track"
                        role="progressbar"
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-valuenow={active.level}
                        aria-label={`${L(active.title)} · ${t.preface.level}`}
                      >
                        <span style={{ width: `${active.level}%` }} />
                      </div>
                    </div>

                    <div className="practice-tools">
                      <span className="practice-tools-label">{t.preface.tools}</span>
                      <ul>
                        {active.tools.map((tool) => (
                          <li key={tool}>{tool}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </div>
              </div>

              <div className="practice-more">
                <span className="practice-more-label">{L(preface.practice.expandingLabel)}</span>
                <ul>
                  {preface.practice.expanding.map((entry) => (
                    <li key={entry.zh}>{L(entry)}</li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
