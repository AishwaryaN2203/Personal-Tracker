import { useEffect, useMemo, useState } from 'react';
import config from '../config/sources.config.json';
import { fetchAllSources, appendManualEntry } from '../lib/ConnectorHub';
import { normalize, minutesFor, toDateKey } from '../lib/normalizers';
import ActivityCard from './ActivityCard';
import MonthlyCalendar from './MonthlyCalendar';
import ProgressBar from './ProgressBar';

const sourcesById = Object.fromEntries(config.sources.map((s) => [s.id, s]));
const todayKey = toDateKey(new Date());

export default function Dashboard() {
  const [entriesBySource, setEntriesBySource] = useState({});
  const [statusBySource, setStatusBySource] = useState({});
  const [tooltip, setTooltip] = useState(null);

  async function loadAll() {
    setStatusBySource(Object.fromEntries(config.sources.map((s) => [s.id, { loading: true }])));

    const results = await fetchAllSources(config.sources);
    const nextEntries = {};
    const nextStatus = {};

    for (const { source, data, error, skipped } of results) {
      nextStatus[source.id] = { loading: false, error, skipped };
      nextEntries[source.id] = error || skipped ? [] : normalize(data, source);
    }

    setEntriesBySource(nextEntries);
    setStatusBySource(nextStatus);
  }

  useEffect(() => {
    loadAll();
  }, []);

  const allEntries = useMemo(() => Object.values(entriesBySource).flat(), [entriesBySource]);

  const todayTotals = useMemo(
    () =>
      config.sources.map((source) => {
        const minutes = (entriesBySource[source.id] ?? [])
          .filter((e) => e.date === todayKey)
          .reduce((sum, e) => sum + minutesFor(e, sourcesById), 0);
        return { source, minutes: Math.round(minutes) };
      }),
    [entriesBySource]
  );

  const entriesByDate = useMemo(() => {
    const map = {};
    for (const entry of allEntries) {
      (map[entry.date] ??= []).push(entry);
    }
    return map;
  }, [allEntries]);

  async function handleLogManualEntry(source, { label, value, pages }) {
    // Awaited so a network-backed write (Airtable) lands before the reload
    // re-fetches — otherwise the just-logged entry can be missing for a beat.
    await appendManualEntry(source, { date: todayKey, label, value, pages });
    loadAll();
  }

  function showTooltip(evt, lines) {
    // Focus events (keyboard hover-parity) have no clientX/Y — anchor to
    // the element itself instead of the pointer in that case.
    if (evt.clientX !== undefined) {
      setTooltip({ x: evt.clientX, y: evt.clientY, lines });
    } else {
      const rect = evt.currentTarget.getBoundingClientRect();
      setTooltip({ x: rect.left, y: rect.bottom, lines });
    }
  }
  function hideTooltip() {
    setTooltip(null);
  }

  return (
    <div className="dashboard">
      <ProgressBar
        totals={todayTotals}
        goalMinutes={config.goals.dailyMinutes}
        onSegmentHover={(e, t) => showTooltip(e, [`${t.source.category}`, `${t.minutes} min`])}
        onSegmentLeave={hideTooltip}
      />

      <div className="dashboard-cards">
        {config.sources.map((source) => (
          <ActivityCard
            key={source.id}
            source={source}
            entries={entriesBySource[source.id] ?? []}
            todayMinutes={todayTotals.find((t) => t.source.id === source.id)?.minutes ?? 0}
            loading={statusBySource[source.id]?.loading}
            error={statusBySource[source.id]?.error}
            onLogManualEntry={handleLogManualEntry}
          />
        ))}
      </div>

      <MonthlyCalendar
        entriesByDate={entriesByDate}
        sources={config.sources}
        goalMinutes={config.goals.dailyMinutes}
        onCellHover={(e, cell) =>
          showTooltip(e, [
            cell.date,
            `${cell.totalMinutes} min`,
            ...cell.categories.map((id) => sourcesById[id]?.category).filter(Boolean),
          ])
        }
        onCellLeave={hideTooltip}
      />

      {tooltip && (
        <div className="viz-tooltip" style={{ left: tooltip.x + 12, top: tooltip.y + 12 }} role="tooltip">
          {tooltip.lines.map((line, i) => (
            <div key={i} className={i === 0 ? 'viz-tooltip-title' : 'viz-tooltip-line'}>
              {line}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
