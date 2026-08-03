import { useMemo, useState } from 'react';
import { colorFor } from '../lib/theme';
import { minutesFor } from '../lib/normalizers';

const WEEKDAY_LABELS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const WEEKS_SHOWN = 22; // ~5 months, rolling — ends this week, no navigation needed

function dateKey(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function hexToRgb(hex) {
  const h = hex.replace('#', '');
  return `${parseInt(h.slice(0, 2), 16)}, ${parseInt(h.slice(2, 4), 16)}, ${parseInt(h.slice(4, 6), 16)}`;
}

function formatDateKey(key) {
  const [year, month, day] = key.split('-').map(Number);
  return new Date(year, month - 1, day).toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  });
}

// Intensity is the sequential channel (one hue, alpha-ramped so it holds
// up in both light and dark without a second hardcoded ramp): near-zero
// recedes toward the surface, the goal and above is full strength.
function intensityFor(minutes, goalMinutes) {
  if (minutes <= 0) return 0;
  const ratio = minutes / goalMinutes;
  if (ratio < 0.15) return 0.16;
  if (ratio < 0.35) return 0.32;
  if (ratio < 0.6) return 0.5;
  if (ratio < 1) return 0.7;
  return 0.92;
}

export default function MonthlyCalendar({ entriesByDate, sources, goalMinutes, onCellHover, onCellLeave }) {
  const [selectedDate, setSelectedDate] = useState(null);
  const [selectedSourceId, setSelectedSourceId] = useState(null); // null = all activities
  const sourcesById = useMemo(() => Object.fromEntries(sources.map((s) => [s.id, s])), [sources]);

  // The heatmap's sequential hue matches whichever activity is filtered —
  // Exercise's color is the default when nothing's selected.
  const heatSource = selectedSourceId
    ? sourcesById[selectedSourceId]
    : sources.find((s) => s.category === 'Exercise') ?? sources[0];
  const heatRgb = hexToRgb(colorFor(heatSource));

  // Per-day totals, filtered to one activity when selected — drives both
  // the heatmap intensity and the day-detail panel below it.
  const dayTotals = useMemo(() => {
    const map = {};
    for (const [date, list] of Object.entries(entriesByDate)) {
      const filtered = selectedSourceId ? list.filter((e) => e.sourceId === selectedSourceId) : list;
      if (filtered.length === 0) continue;
      map[date] = {
        totalMinutes: Math.round(filtered.reduce((sum, e) => sum + minutesFor(e, sourcesById), 0)),
        categories: Array.from(new Set(filtered.map((e) => e.sourceId))),
      };
    }
    return map;
  }, [entriesByDate, sourcesById, selectedSourceId]);

  const detailEntries = selectedDate
    ? (entriesByDate[selectedDate] ?? []).filter((e) => !selectedSourceId || e.sourceId === selectedSourceId)
    : [];

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const todayKey = dateKey(today);

  // Full Sun–Sat weeks as columns, most recent WEEKS_SHOWN of them, always
  // ending with the current week — a rolling window instead of one month,
  // so there's real history to see without needing prev/next controls.
  const { days, monthLabels } = useMemo(() => {
    const endOfWeek = new Date(today);
    endOfWeek.setDate(endOfWeek.getDate() + (6 - endOfWeek.getDay()));
    const startOfGrid = new Date(endOfWeek);
    startOfGrid.setDate(startOfGrid.getDate() - (WEEKS_SHOWN * 7 - 1));

    const allDays = [];
    const labels = [];
    let lastMonth = null;
    for (let w = 0; w < WEEKS_SHOWN; w++) {
      const weekStart = new Date(startOfGrid);
      weekStart.setDate(weekStart.getDate() + w * 7);
      for (let d = 0; d < 7; d++) {
        const date = new Date(weekStart);
        date.setDate(date.getDate() + d);
        allDays.push(date);
      }
      const month = weekStart.getMonth();
      labels.push(month !== lastMonth ? weekStart.toLocaleString(undefined, { month: 'short' }) : '');
      lastMonth = month;
    }
    return { days: allDays, monthLabels: labels };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [todayKey]);

  return (
    <section className="calendar-card" aria-label="Activity heatmap">
      <h2>{selectedSourceId ? `Activity heatmap — ${sourcesById[selectedSourceId].category}` : 'Activity heatmap'}</h2>

      <div className="heatmap-scroll">
        <div className="heatmap-months" style={{ gridTemplateColumns: `repeat(${WEEKS_SHOWN}, 13px)` }}>
          {monthLabels.map((label, i) => (
            <span key={i} className="heatmap-month-label">
              {label}
            </span>
          ))}
        </div>

        <div className="heatmap-body">
          <div className="heatmap-weekday-labels">
            {WEEKDAY_LABELS.map((wd, i) => (
              <span key={i} className="heatmap-weekday-label">
                {wd}
              </span>
            ))}
          </div>

          <div className="heatmap-grid">
            {days.map((date) => {
              const key = dateKey(date);
              if (date > today) return <div key={key} className="heatmap-cell heatmap-cell-future" />;

              const entry = dayTotals[key];
              const totalMinutes = entry?.totalMinutes ?? 0;
              const intensity = intensityFor(totalMinutes, goalMinutes);
              const isToday = key === todayKey;
              const isSelected = key === selectedDate;

              return (
                <button
                  key={key}
                  type="button"
                  className={`heatmap-cell${isToday ? ' heatmap-cell-today' : ''}`}
                  style={{
                    background: `rgba(${heatRgb}, ${intensity})`,
                    ...(isSelected && { boxShadow: `0 0 0 2px rgb(${heatRgb})` }),
                  }}
                  aria-pressed={isSelected}
                  aria-label={`${key}: ${totalMinutes} minutes`}
                  onClick={() => setSelectedDate((d) => (d === key ? null : key))}
                  onPointerMove={(e) =>
                    onCellHover?.(e, { date: key, totalMinutes, categories: entry?.categories ?? [] })
                  }
                  onFocus={(e) => onCellHover?.(e, { date: key, totalMinutes, categories: entry?.categories ?? [] })}
                  onPointerLeave={onCellLeave}
                  onBlur={onCellLeave}
                />
              );
            })}
          </div>
        </div>
      </div>

      <div className="heatmap-scale">
        <span>Less</span>
        {[0, 0.16, 0.32, 0.5, 0.7, 0.92].map((v) => (
          <span key={v} className="heatmap-scale-swatch" style={{ background: `rgba(${heatRgb}, ${v})` }} />
        ))}
        <span>More</span>
      </div>

      {selectedDate && (
        <div className="calendar-detail">
          <div className="calendar-detail-header">
            <h3>{formatDateKey(selectedDate)}</h3>
            <span className="calendar-detail-total">{dayTotals[selectedDate]?.totalMinutes ?? 0} min</span>
            <button
              type="button"
              className="calendar-detail-close"
              onClick={() => setSelectedDate(null)}
              aria-label="Close day detail"
            >
              ✕
            </button>
          </div>

          {detailEntries.length === 0 ? (
            <p className="calendar-detail-empty">Nothing logged this day.</p>
          ) : (
            <ul className="activity-card-list calendar-detail-list">
              {detailEntries.map((e) => (
                <li key={e.id}>
                  <span className="calendar-detail-entry-main">
                    <span className="calendar-detail-dot" style={{ background: colorFor(sourcesById[e.sourceId]) }} />
                    <span className="calendar-detail-icon">{sourcesById[e.sourceId]?.icon}</span>
                    <span className="activity-entry-label">{e.label}</span>
                  </span>
                  <span className="activity-entry-value">
                    {e.value} {e.unit}
                    {e.pages ? ` · ${e.pages}p` : ''}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <ul className="calendar-legend calendar-legend-filterable">
        {sources.map((s) => {
          const isSelected = s.id === selectedSourceId;
          const isDimmed = selectedSourceId !== null && !isSelected;
          return (
            <li key={s.id}>
              <button
                type="button"
                className={`legend-chip${isSelected ? ' legend-chip-selected' : ''}${isDimmed ? ' legend-chip-dimmed' : ''}`}
                aria-pressed={isSelected}
                onClick={() => setSelectedSourceId((id) => (id === s.id ? null : s.id))}
              >
                <span className="legend-swatch" style={{ background: colorFor(s) }} />
                <span className="legend-icon">{s.icon}</span>
                <span className="legend-label">{s.category}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
