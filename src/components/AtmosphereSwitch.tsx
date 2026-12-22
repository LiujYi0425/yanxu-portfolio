import { useI18n } from '../lib/i18n';
import { ATMOSPHERES } from '../lib/atmospheres';
import type { Atmosphere } from '../types';

interface Props {
  atmosphere: Atmosphere;
  onChange: (atmosphere: Atmosphere) => void;
  showLabels?: boolean;
}

export function AtmosphereSwitch({ atmosphere, onChange, showLabels = false }: Props) {
  const { t } = useI18n();
  return (
    <div
      className={`atmo-switch glass-pill ${showLabels ? 'atmo-switch--labels' : ''}`}
      role="group"
      aria-label={t.header.atmosphereLabel}
    >
      {ATMOSPHERES.map((item) => (
        <button
          key={item}
          type="button"
          className={`atmo-option atmo-option--${item} ${atmosphere === item ? 'is-on' : ''}`}
          aria-pressed={atmosphere === item}
          aria-label={t.atmosphere[item]}
          title={t.atmosphere[item]}
          onClick={() => onChange(item)}
        >
          <i aria-hidden="true" />
          <span className="atmo-option__label">{t.atmosphere[item]}</span>
        </button>
      ))}
    </div>
  );
}
