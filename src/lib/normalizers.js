// Transforms each source's raw payload into the dashboard's one shared shape:
// { id, sourceId, category, color, icon, date, label, value, unit, url }
// New source, new data shape? Register a function here and point
// sources.config.json's "normalizer" field at its key.

// Local-date key (not UTC) so entries line up with the calendar's day
// cells and with "today" as the viewer's browser sees it.
export function toDateKey(dateStr) {
  const d = new Date(dateStr);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function normalizeStrava(raw, source) {
  return raw.map((activity) => ({
    id: `strava-${activity.id}`,
    sourceId: source.id,
    category: source.category,
    color: source.color,
    icon: source.icon,
    date: toDateKey(activity.start_date),
    label: activity.name,
    value: Math.round((activity.moving_time || 0) / 60),
    unit: 'minutes',
    url: `https://www.strava.com/activities/${activity.id}`,
  }));
}

function normalizeGithub(raw, source) {
  return raw
    .filter((event) => event.type === 'PushEvent')
    .flatMap((event) =>
      (event.payload?.commits ?? [{ sha: event.id, message: `Push to ${event.repo?.name}` }]).map(
        (commit) => ({
          id: `github-${commit.sha ?? event.id}`,
          sourceId: source.id,
          category: source.category,
          color: source.color,
          icon: source.icon,
          date: toDateKey(event.created_at),
          label: commit.message,
          value: 1,
          unit: 'commits',
          url: `https://github.com/${event.repo?.name}`,
        })
      )
    );
}

function normalizeSubstack(raw, source) {
  return raw.map((item, index) => ({
    id: `substack-${index}-${item.pubDate}`,
    sourceId: source.id,
    category: source.category,
    color: source.color,
    icon: source.icon,
    date: toDateKey(item.pubDate),
    label: item.title,
    value: 1,
    unit: 'posts',
    url: item.link,
  }));
}

// Manual entries look like: { id, date: "YYYY-MM-DD", label, value, pages? }
// — from localStorage or Airtable, same shape either way (see ConnectorHub).
function normalizeManual(raw, source) {
  return raw.map((entry) => ({
    id: `${source.id}-${entry.id}`,
    sourceId: source.id,
    category: source.category,
    color: source.color,
    icon: source.icon,
    date: entry.date,
    label: entry.label,
    value: entry.value,
    unit: source.unit,
    url: entry.url ?? null,
    pages: entry.pages,
  }));
}

const NORMALIZERS = {
  strava: normalizeStrava,
  github: normalizeGithub,
  substack: normalizeSubstack,
  manual: normalizeManual,
};

export function normalize(raw, source) {
  const fn = NORMALIZERS[source.normalizer];
  if (!fn) throw new Error(`No normalizer registered for "${source.normalizer}"`);
  return fn(raw, source);
}

export function minutesFor(entry, sourcesById) {
  const factor = sourcesById[entry.sourceId]?.minutesPerUnit ?? 1;
  return entry.value * factor;
}
