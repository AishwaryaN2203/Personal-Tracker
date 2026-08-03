// Generic fetcher for every source declared in sources.config.json.
// Adding a source never requires touching this file — only the JSON config
// and, if the shape of the data is new, a matching function in normalizers.js.

const cache = new Map();
const CACHE_TTL_MS = 5 * 60 * 1000;

function resolveEnv(key) {
  if (!key) return undefined;
  return import.meta.env[key];
}

function buildUrl(template) {
  return template.replace(/\{\{(\w+)\}\}/g, (_, envKey) => resolveEnv(envKey) ?? '');
}

async function fetchRest(source) {
  const { request } = source;
  const token = resolveEnv(request.tokenEnv);
  // A base lets same-origin routes (e.g. the Strava dev-server proxy at
  // /api/strava/activities) resolve as relative URLs; absolute URLs ignore it.
  const url = new URL(buildUrl(request.url), window.location.origin);
  if (request.params) {
    Object.entries(request.params).forEach(([key, value]) => url.searchParams.set(key, value));
  }

  const headers = {};
  if (request.authHeader && token) {
    headers[request.authHeader] = request.authPrefix ? `${request.authPrefix} ${token}` : token;
  }

  const res = await fetch(url.toString(), { method: request.method || 'GET', headers });
  if (!res.ok) throw new Error(`${source.name}: ${res.status} ${res.statusText}`);
  return res.json();
}

async function fetchRss(source) {
  const feedUrl = resolveEnv(source.request.feedUrlEnv);
  if (!feedUrl) throw new Error(`${source.name}: no feed URL configured`);

  // Routed through the dev-server's rss-proxy — almost no RSS feed sends
  // CORS headers, so a direct browser fetch would be blocked.
  const res = await fetch(`/api/rss-proxy?url=${encodeURIComponent(feedUrl)}`);
  if (!res.ok) throw new Error(`${source.name}: ${res.status} ${res.statusText}`);

  const text = await res.text();
  const doc = new DOMParser().parseFromString(text, 'application/xml');
  return Array.from(doc.querySelectorAll('item')).map((item) => ({
    title: item.querySelector('title')?.textContent ?? '',
    link: item.querySelector('link')?.textContent ?? '',
    pubDate: item.querySelector('pubDate')?.textContent ?? '',
  }));
}

// Airtable record -> our flat manual-entry shape. Field names (Date/Title/
// Minutes/Pages) must match the Airtable table's actual columns exactly.
// Pages is optional — undefined if the column is blank or doesn't exist.
function fromAirtableRecord(record) {
  return {
    id: record.id,
    date: record.fields.Date,
    label: record.fields.Title,
    value: record.fields.Minutes,
    pages: record.fields.Pages,
  };
}

async function fetchManual(source) {
  const { airtableTable, storageKey } = source.request;

  if (airtableTable) {
    const res = await fetch(`/api/airtable/${encodeURIComponent(airtableTable)}`);
    if (!res.ok) throw new Error(`${source.name}: ${res.status} ${await res.text()}`);
    const { records } = await res.json();
    return records.map(fromAirtableRecord);
  }

  const raw = localStorage.getItem(storageKey);
  return raw ? JSON.parse(raw) : [];
}

async function fetchMcp(source) {
  throw new Error(
    `${source.name}: type "mcp" can't be called from the browser. Proxy the MCP call ` +
      `through a small backend/API route that returns JSON, then set this source's type to "rest".`
  );
}

const FETCHERS = { rest: fetchRest, rss: fetchRss, manual: fetchManual, mcp: fetchMcp };

export async function fetchSource(source) {
  if (!source.enabled) return { source, data: [], skipped: true };

  const cached = cache.get(source.id);
  if (cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
    return { source, data: cached.data, cached: true };
  }

  const fetcher = FETCHERS[source.type];
  if (!fetcher) throw new Error(`Unknown source type "${source.type}" for ${source.name}`);

  try {
    const data = await fetcher(source);
    cache.set(source.id, { data, timestamp: Date.now() });
    return { source, data };
  } catch (err) {
    return { source, data: [], error: err.message };
  }
}

export async function fetchAllSources(sources) {
  return Promise.all(sources.map(fetchSource));
}

export function clearCache(sourceId) {
  if (sourceId) cache.delete(sourceId);
  else cache.clear();
}

// Appends a { date, label, value, pages? } entry to a manual-type source's
// log (e.g. logging a Fable reading session) — Airtable if
// request.airtableTable is set, otherwise localStorage.
export async function appendManualEntry(source, entry) {
  const { airtableTable, storageKey } = source.request;

  if (airtableTable) {
    const fields = { Date: entry.date, Title: entry.label, Minutes: entry.value };
    if (entry.pages !== undefined && entry.pages !== '') fields.Pages = entry.pages;

    const res = await fetch(`/api/airtable/${encodeURIComponent(airtableTable)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ records: [{ fields }] }),
    });
    if (!res.ok) throw new Error(`${source.name}: ${res.status} ${await res.text()}`);
    clearCache(source.id);
    return;
  }

  const existing = JSON.parse(localStorage.getItem(storageKey) || '[]');
  const updated = [...existing, { id: crypto.randomUUID(), ...entry }];
  localStorage.setItem(storageKey, JSON.stringify(updated));
  clearCache(source.id);
  return updated;
}
