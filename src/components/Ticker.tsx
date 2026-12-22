import { site, useI18n } from '../lib/i18n';
import { SparkleIcon } from './Icons';

/** Slim frosted paper ticker of capability keywords. */
export function Ticker() {
  const { L } = useI18n();
  const items = [...site.ticker, ...site.ticker];
  return (
    <div className="ticker" aria-hidden="true">
      <div className="ticker__track">
        {[0, 1].map((run) => (
          <ul className="ticker__group" key={run}>
            {items.map((item, index) => (
              <li key={`${run}-${index}`} className={`accent-a${(index % 7) + 1}`}>
                <SparkleIcon size={13} />
                <span>{L(item)}</span>
              </li>
            ))}
          </ul>
        ))}
      </div>
    </div>
  );
}
