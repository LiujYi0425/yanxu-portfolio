import { MOODS } from '../lib/moods';
import { useI18n } from '../lib/i18n';
import type { Mood } from '../types';

interface Props {
  mood: Mood;
  onChange: (mood: Mood) => void;
  showLabels?: boolean;
}

export function MoodSwitch({ mood, onChange, showLabels = false }: Props) {
  const { t } = useI18n();
  const labels: Record<Mood, string> = { oat: t.mood.oat, porcelain: t.mood.porcelain, clay: t.mood.clay };
  const zh: Record<Mood, string> = { oat: t.mood.oatZh, porcelain: t.mood.porcelainZh, clay: t.mood.clayZh };
  return (
    <div className={`mood-switch ${showLabels ? 'mood-switch--labels' : ''}`} role="group" aria-label={t.mood.label}>
      {MOODS.map((item) => (
        <button
          key={item}
          type="button"
          className={`mood-dot mood-dot--${item} ${mood === item ? 'is-active' : ''}`}
          aria-pressed={mood === item}
          aria-label={`${labels[item]} ${zh[item]}`}
          title={`${labels[item]} · ${zh[item]}`}
          onClick={() => onChange(item)}
        >
          <i aria-hidden="true" />
          {showLabels && (
            <span>
              {labels[item]} <small lang="zh-Hans">{zh[item]}</small>
            </span>
          )}
        </button>
      ))}
    </div>
  );
}
