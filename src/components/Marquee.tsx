import { site } from '../lib/i18n';

/** Decorative bilingual ticker; duplicated for a seamless loop. */
export function Marquee() {
  const items = [...site.marquee, ...site.marquee];
  return (
    <div className="marquee" aria-hidden="true">
      <div className="marquee-rule" />
      <div className="marquee-viewport">
        <div className="marquee-track">
          {[0, 1].map((run) => (
            <ul className="marquee-group" key={run}>
              {items.map((item, index) => (
                <li key={`${run}-${index}`} className={`marquee-item c-${['vermilion', 'azurite', 'gamboge', 'jade', 'mauve', 'indigo'][index % 6]}`}>
                  <span className="marquee-star" aria-hidden="true">
                    ✦
                  </span>
                  <span className="marquee-zh">{item.zh}</span>
                  <em>{item.en}</em>
                </li>
              ))}
            </ul>
          ))}
        </div>
      </div>
      <div className="marquee-rule" />
    </div>
  );
}
