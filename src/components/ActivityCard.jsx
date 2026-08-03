import { useState } from 'react';
import { colorFor } from '../lib/theme';
import { toDateKey } from '../lib/normalizers';

const todayKey = toDateKey(new Date());

export default function ActivityCard({ source, entries, todayMinutes, loading, error, onLogManualEntry }) {
  const [label, setLabel] = useState('');
  const [minutes, setMinutes] = useState('');
  const [pages, setPages] = useState('');

  const today = entries.filter((e) => e.date === todayKey);

  function handleSubmit(e) {
    e.preventDefault();
    if (!label.trim() || !minutes) return;
    onLogManualEntry(source, {
      label: label.trim(),
      value: Number(minutes),
      pages: pages ? Number(pages) : undefined,
    });
    setLabel('');
    setMinutes('');
    setPages('');
  }

  return (
    <article className="activity-card" style={{ '--card-accent': colorFor(source) }}>
      <header className="activity-card-header">
        <span className="activity-card-icon">{source.icon}</span>
        <div>
          <h3>{source.category}</h3>
          <span className="activity-card-source">{source.name}</span>
        </div>
        <span className="activity-card-today">{todayMinutes} min today</span>
      </header>

      {error && <p className="activity-card-error">{error}</p>}
      {loading && !error && <p className="activity-card-loading">Loading…</p>}

      {!loading && !error && today.length === 0 && <p className="activity-card-empty">Nothing logged today.</p>}

      <ul className="activity-card-list">
        {today.map((entry) => (
          <li key={entry.id}>
            <span className="activity-entry-label">{entry.label}</span>
            <span className="activity-entry-value">
              {entry.value} {entry.unit}
              {entry.pages ? ` · ${entry.pages}p` : ''}
            </span>
          </li>
        ))}
      </ul>

      {source.type === 'manual' && (
        <form className="activity-card-form" onSubmit={handleSubmit}>
          <input
            type="text"
            placeholder="Title"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            aria-label={`Log a new ${source.category} entry`}
          />
          <input
            type="number"
            min="1"
            placeholder="Min"
            value={minutes}
            onChange={(e) => setMinutes(e.target.value)}
            aria-label="Minutes"
          />
          <input
            type="number"
            min="1"
            placeholder="Pages"
            value={pages}
            onChange={(e) => setPages(e.target.value)}
            aria-label="Pages (optional)"
          />
          <button type="submit">Log</button>
        </form>
      )}
    </article>
  );
}
