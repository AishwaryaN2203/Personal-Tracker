import { colorFor } from '../lib/theme';

// Stacked, per-category segments toward the daily minutes goal.
// `totals` is [{ source, minutes }], already in config/category order.
export default function ProgressBar({ totals, goalMinutes, onSegmentHover, onSegmentLeave }) {
  const totalMinutes = totals.reduce((sum, t) => sum + t.minutes, 0);
  const pct = Math.min(100, Math.round((totalMinutes / goalMinutes) * 100));

  return (
    <section className="progress-card" aria-label="Today's progress toward daily goal">
      <div className="progress-header">
        <h2>Today</h2>
        <span className="progress-total">
          {totalMinutes} / {goalMinutes} min <span className="progress-pct">({pct}%)</span>
        </span>
      </div>

      <div className="progress-track" role="img" aria-label={`${totalMinutes} of ${goalMinutes} minutes logged today`}>
        {totals.map((t, i) => {
          if (t.minutes <= 0) return null;
          const widthPct = Math.max((t.minutes / goalMinutes) * 100, 0.5);
          const isFirst = i === totals.findIndex((x) => x.minutes > 0);
          const remaining = totals.slice(i + 1).some((x) => x.minutes > 0);
          return (
            <div
              key={t.source.id}
              className="progress-segment"
              style={{
                width: `${widthPct}%`,
                background: colorFor(t.source),
                borderTopLeftRadius: isFirst ? 4 : 0,
                borderBottomLeftRadius: isFirst ? 4 : 0,
                borderTopRightRadius: !remaining && pct < 100 ? 4 : 0,
                borderBottomRightRadius: !remaining && pct < 100 ? 4 : 0,
                marginRight: remaining ? 2 : 0,
              }}
              tabIndex={0}
              onPointerMove={(e) => onSegmentHover?.(e, t)}
              onFocus={(e) => onSegmentHover?.(e, t)}
              onPointerLeave={onSegmentLeave}
              onBlur={onSegmentLeave}
            />
          );
        })}
      </div>

      <ul className="progress-legend">
        {totals.map((t) => (
          <li key={t.source.id}>
            <span className="legend-swatch" style={{ background: colorFor(t.source) }} />
            <span className="legend-icon">{t.source.icon}</span>
            <span className="legend-label">{t.source.category}</span>
            <span className="legend-value">{t.minutes} min</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
