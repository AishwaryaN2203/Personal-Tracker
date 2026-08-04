# Personal Tracker

A single dashboard for activity spread across multiple platforms — exercise, code,
writing, reading — with a daily-goal progress bar and a rolling activity heatmap
(GitHub-contributions style — weeks as columns, days as rows, ~5 months at a glance,
click a day to see what was logged).

## Structure

```
src/
├── config/
│   └── sources.config.json   # every source lives here — id, category, color, request shape
├── lib/
│   ├── ConnectorHub.js       # generic fetcher: rest / rss / manual / mcp
│   ├── normalizers.js        # raw payload → { id, category, date, value, unit, ... }
│   └── theme.js              # resolves each source's light/dark color
├── components/
│   ├── Dashboard.jsx         # loads config, fetches, normalizes, wires up state
│   ├── ActivityCard.jsx      # per-source summary + manual-log form
│   ├── MonthlyCalendar.jsx   # rolling weeks×days activity heatmap, click for day detail
│   └── ProgressBar.jsx       # stacked daily-goal bar
├── App.jsx / main.jsx / App.css
server/
├── lib/strava-token.js       # shared Strava token-refresh logic (used by both runtimes below)
└── exchange-code.js          # one-time CLI helper to get your first Strava refresh_token
api/                           # Vercel Serverless Functions — deployed-build versions of the
│                               # same three proxy routes vite.config.js defines for local dev
├── strava/activities.js
├── airtable/[table].js
└── rss-proxy.js
vite.config.js                # local-dev versions of those proxy routes (Vite dev-server middleware)
```

## Run it

```
npm install
npm run dev
```

Opens at http://localhost:3000 — one process, one command, for every source
including Strava (see below for why).

## Connecting real data

Copy `.env.example` to `.env` and fill in what you have — sources with missing
env vars just show an inline error on their card, nothing else breaks.

- **GitHub** — works immediately with just `VITE_GITHUB_USERNAME` (public events,
  no token required; add `VITE_GITHUB_TOKEN` to raise the rate limit).
- **Substack** — needs `VITE_SUBSTACK_FEED_URL` (your publication's `/feed` URL,
  e.g. `https://yourname.substack.com/feed` — note this is your publication's
  own subdomain, not a `substack.com/@handle` reader-profile URL, which is a
  different thing). Fetched through the `rss-proxy` dev-server plugin in
  `vite.config.js`, since RSS feeds essentially never send CORS headers and a
  direct browser fetch would be blocked.
- **Fable** — has no public API, so it's logged manually via the form on its
  card. With `AIRTABLE_TOKEN`/`AIRTABLE_BASE_ID` unset, entries write to
  `localStorage`; set them (see "Airtable setup" below) and entries sync to
  Airtable instead — same `manual` connector type either way, just a
  different backend.

### Strava setup

Strava access tokens expire after 6 hours, and refreshing one requires a
`client_secret` — which can't safely live in browser JS (anything prefixed
`VITE_` gets bundled straight into client code). So Strava's request in
`sources.config.json` points at `/api/strava/activities`, a route added by
the `strava-proxy` plugin in `vite.config.js`. That plugin body runs in Node
as part of the dev server, not in the browser, so it's safe to hold the
secret there and refresh the token automatically — same origin, same
process, same `npm run dev`.

One-time setup:

1. Create an app at the [Strava API settings page](https://www.strava.com/settings/api).
   For **Authorization Callback Domain**, enter `localhost` — Strava checks that
   the OAuth redirect's domain matches this, and for local personal use nothing
   needs to actually be listening there.
2. Copy the app's **Client ID** and **Client Secret** into `.env` as
   `STRAVA_CLIENT_ID` / `STRAVA_CLIENT_SECRET`.

   The same settings page also shows a ready-made "Your Refresh Token" — it's
   tempting to use directly, but it's usually scoped to just `read` (basic
   profile), not `activity:read_all`, so calls to `/athlete/activities` fail
   with `"activity:read_permission": "missing"`. Steps 3–4 below get you a
   refresh token with the right scope; do them even for your own account.
3. Visit this URL in your browser (swap in your own client_id), approve access,
   and you'll be redirected to a `localhost` URL that fails to load — that's
   expected, just copy the `code=` value out of its address bar:
   ```
   https://www.strava.com/oauth/authorize?client_id=YOUR_CLIENT_ID&redirect_uri=http://localhost&response_type=code&scope=activity:read_all
   ```
4. Exchange that code for a refresh token:
   ```
   npm run strava:token -- <code>
   ```
   Paste the `STRAVA_REFRESH_TOKEN` it prints into `.env`.
5. Run `npm run dev` (restart it if it's already running, so it picks up the
   new `.env` values). The dev-server plugin refreshes the access token
   automatically from here on — nothing to redo when it expires.

Note this proxy only exists while `vite dev` is running — `npm run build`
produces static files with no backend. Fine for a local personal dashboard;
if you ever deploy this, Strava would need a real server or serverless
function to hold the secret instead.

### Airtable setup

`localStorage` only lives in one browser — clear site data or switch devices
and Fable's log is gone. Pointing it at Airtable instead fixes that, using
the same held-server-side-only pattern as Strava: `AIRTABLE_TOKEN` is read in
`vite.config.js`'s `airtable-proxy` plugin, never sent to the browser. The
browser calls `/api/airtable/:table` on the same origin; the plugin adds the
token and forwards to Airtable.

One-time setup:

1. Create an Airtable base with a table named to match `sources.config.json`'s
   `request.airtableTable` (`"Fable"` by default). Add these fields, named
   exactly (case-sensitive — Airtable's API matches on the literal column
   name):
   - `Date` — Date field
   - `Title` — Single line text (the book title)
   - `Minutes` — Number (time spent)
   - `Pages` — Number, optional (blank is fine — the form field is optional too)
2. Grab the **Base ID** from the base's API docs page (Help → API
   documentation, or `airtable.com/api/` while the base is open) — it looks
   like `appXXXXXXXXXXXXXX`. Put it in `.env` as `AIRTABLE_BASE_ID`.
3. Create a token at [airtable.com/create/tokens](https://airtable.com/create/tokens)
   scoped to just this base, with `data.records:read` and `data.records:write`
   scopes. Put it in `.env` as `AIRTABLE_TOKEN`.
4. Run `npm run dev` (restart if already running). Existing `localStorage`
   entries aren't migrated automatically — re-log anything you want carried
   over, or copy it into the Airtable table by hand.

To opt a different manual source into Airtable, add `airtableTable` to its
`request` block in `sources.config.json`; without that field it keeps using
`localStorage` as before.

## Deploying to Vercel

Vite's dev-server plugins in `vite.config.js` (the Strava/Airtable/RSS proxies)
only run under `vite dev` — `vite build` produces plain static files with no
backend at all. So the deployed app uses **Vercel Serverless Functions**
under `api/` instead, at the exact same routes the frontend already calls
(`/api/strava/activities`, `/api/airtable/:table`, `/api/rss-proxy`) — nothing
in `src/` needs to change to support deployment, only where those routes are
implemented.

1. Push this repo to GitHub (if it isn't already).
2. At [vercel.com](https://vercel.com), **Add New Project** → import the repo.
   Vercel auto-detects it as a Vite project — default build command
   (`vite build` via `npm run build`) and output directory (`dist`) are
   already correct, and it picks up everything under `api/` as functions
   automatically. No `vercel.json` needed.
3. Before the first real deploy, go to **Project Settings → Environment
   Variables** and add every value from your local `.env` — both the
   `VITE_`-prefixed ones (needed at *build* time, to inline into the client
   bundle) and the server-only ones (`STRAVA_*`, `AIRTABLE_*`, needed at
   *runtime* by the functions in `api/`). Same rule as local dev: only
   `VITE_`-prefixed values ever reach the browser.
4. Deploy (or redeploy, if you deployed before adding the env vars — a build
   without them just inlines empty strings for the `VITE_*` ones).

One real difference from local dev: Vercel functions don't reliably stay warm
between requests, so `server/lib/strava-token.js`'s in-memory token cache may
not persist across invocations the way it does in one long-running local
`npm run dev` process — expect an extra Strava token refresh on some requests.
Not a problem at personal-dashboard traffic levels; not worth solving with an
external cache store for this scale.

## Adding a 5th source (e.g. Goodreads)

Add an entry to `sources.config.json` — no other file changes required unless
the API returns a genuinely new data shape:

```json
{
  "id": "goodreads",
  "name": "Goodreads",
  "category": "Reading",
  "color": "#e87ba4",
  "colorDark": "#d55181",
  "icon": "📖",
  "type": "rest",
  "enabled": true,
  "normalizer": "manual",
  "unit": "minutes",
  "minutesPerUnit": 1,
  "request": { "url": "..." }
}
```

If the response shape doesn't match an existing normalizer, add one function to
`normalizers.js` and register it under a new key — `Dashboard.jsx` and every
component already render generically off the config, so nothing else changes.

`color` / `colorDark` should be validated together with the other sources'
colors (see the dataviz skill's `validate_palette.js`) before shipping —
category color is the identity channel across the progress bar and calendar.

## Notes

- Colors are the dataviz-skill's default categorical palette (validated for
  colorblind-safe adjacent contrast in both light and dark), not each
  platform's brand color — brand color, if used directly, failed the CVD
  check. Brand identity instead comes from each source's icon and name.
- The calendar's heat is a single sequential hue (alpha-ramped), not a
  discrete brand-color mix, so total-minutes intensity reads independently of
  which categories contributed.
