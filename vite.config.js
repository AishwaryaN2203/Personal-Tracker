import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

// Runs inside the Vite dev server (Node, not the browser), so it's the one
// place allowed to hold the Strava client_secret. It refreshes the access
// token as needed and exposes /api/strava/activities on the same origin as
// the app — no separate process, no CORS, no secret ever reaches client JS.
function stravaProxyPlugin(env) {
  let tokenCache = null // { accessToken, expiresAt (unix seconds) }

  async function getAccessToken() {
    if (tokenCache && tokenCache.expiresAt > Date.now() / 1000 + 60) {
      return tokenCache.accessToken
    }

    const { STRAVA_CLIENT_ID, STRAVA_CLIENT_SECRET, STRAVA_REFRESH_TOKEN } = env
    if (!STRAVA_CLIENT_ID || !STRAVA_CLIENT_SECRET || !STRAVA_REFRESH_TOKEN) {
      throw new Error('Missing STRAVA_CLIENT_ID / STRAVA_CLIENT_SECRET / STRAVA_REFRESH_TOKEN in .env')
    }

    const res = await fetch('https://www.strava.com/oauth/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        client_id: STRAVA_CLIENT_ID,
        client_secret: STRAVA_CLIENT_SECRET,
        grant_type: 'refresh_token',
        refresh_token: STRAVA_REFRESH_TOKEN,
      }),
    })
    if (!res.ok) throw new Error(`Strava token refresh failed: ${res.status} ${await res.text()}`)

    const data = await res.json()
    tokenCache = { accessToken: data.access_token, expiresAt: data.expires_at }
    return tokenCache.accessToken
  }

  return {
    name: 'strava-proxy',
    configureServer(server) {
      server.middlewares.use('/api/strava/activities', async (req, res) => {
        try {
          const accessToken = await getAccessToken()
          const perPage = new URL(req.url, 'http://localhost').searchParams.get('per_page') || 30
          const upstream = await fetch(
            `https://www.strava.com/api/v3/athlete/activities?per_page=${encodeURIComponent(perPage)}`,
            { headers: { Authorization: `Bearer ${accessToken}` } }
          )
          res.statusCode = upstream.status
          res.setHeader('Content-Type', 'application/json')
          res.end(await upstream.text())
        } catch (err) {
          res.statusCode = 500
          res.setHeader('Content-Type', 'application/json')
          res.end(JSON.stringify({ error: err.message }))
        }
      })
    },
  }
}

// Same idea as the Strava plugin: the Airtable token is read here (Node),
// never shipped to the browser. Exposes /api/airtable/:table for GET (list
// records) and POST (create a record) — used by manual-type sources that
// set request.airtableTable in sources.config.json instead of storageKey.
function airtableProxyPlugin(env) {
  const { AIRTABLE_TOKEN, AIRTABLE_BASE_ID } = env

  function airtableUrl(table) {
    return `https://api.airtable.com/v0/${AIRTABLE_BASE_ID}/${encodeURIComponent(table)}`
  }

  return {
    name: 'airtable-proxy',
    configureServer(server) {
      server.middlewares.use('/api/airtable', async (req, res) => {
        try {
          if (!AIRTABLE_TOKEN || !AIRTABLE_BASE_ID) {
            throw new Error('Missing AIRTABLE_TOKEN / AIRTABLE_BASE_ID in .env')
          }

          // Mounted at /api/airtable, so req.url here is the remainder, e.g. "/Fable".
          const table = decodeURIComponent(req.url.replace(/^\//, '').split('?')[0])
          if (!table) throw new Error('Missing Airtable table name in request path')

          const headers = { Authorization: `Bearer ${AIRTABLE_TOKEN}`, 'Content-Type': 'application/json' }

          let upstream
          if (req.method === 'GET') {
            upstream = await fetch(airtableUrl(table), { headers })
          } else if (req.method === 'POST') {
            let body = ''
            for await (const chunk of req) body += chunk
            upstream = await fetch(airtableUrl(table), { method: 'POST', headers, body })
          } else {
            res.statusCode = 405
            res.end(JSON.stringify({ error: 'Method not allowed' }))
            return
          }

          res.statusCode = upstream.status
          res.setHeader('Content-Type', 'application/json')
          res.end(await upstream.text())
        } catch (err) {
          res.statusCode = 500
          res.setHeader('Content-Type', 'application/json')
          res.end(JSON.stringify({ error: err.message }))
        }
      })
    },
  }
}

// Almost no RSS feed sends Access-Control-Allow-Origin (RSS predates
// browser-side fetching), so a direct browser fetch to any feed gets
// CORS-blocked. This is a plain passthrough — no secret, no auth — just a
// same-origin hop so the browser is fetching from us instead of the feed
// host directly. Generic across every rss-type source, not Substack-specific.
function rssProxyPlugin() {
  return {
    name: 'rss-proxy',
    configureServer(server) {
      server.middlewares.use('/api/rss-proxy', async (req, res) => {
        try {
          const feedUrl = new URL(req.url, 'http://localhost').searchParams.get('url')
          if (!feedUrl) throw new Error('Missing "url" query param')

          const upstream = await fetch(feedUrl, { headers: { 'User-Agent': 'Mozilla/5.0' } })
          res.statusCode = upstream.status
          res.setHeader('Content-Type', upstream.headers.get('content-type') || 'application/xml')
          res.end(await upstream.text())
        } catch (err) {
          res.statusCode = 500
          res.setHeader('Content-Type', 'application/json')
          res.end(JSON.stringify({ error: err.message }))
        }
      })
    },
  }
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  return {
    plugins: [react(), stravaProxyPlugin(env), airtableProxyPlugin(env), rssProxyPlugin()],
    server: {
      port: 3000,
    },
  }
})
