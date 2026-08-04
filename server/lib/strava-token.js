// Shared between the local dev-server plugin (vite.config.js) and the
// Vercel serverless function (api/strava/activities.js) so the token-refresh
// logic exists in exactly one place across both runtimes.
let tokenCache = null; // { accessToken, expiresAt (unix seconds) }

export async function getStravaAccessToken(env) {
  if (tokenCache && tokenCache.expiresAt > Date.now() / 1000 + 60) {
    return tokenCache.accessToken;
  }

  const { STRAVA_CLIENT_ID, STRAVA_CLIENT_SECRET, STRAVA_REFRESH_TOKEN } = env;
  if (!STRAVA_CLIENT_ID || !STRAVA_CLIENT_SECRET || !STRAVA_REFRESH_TOKEN) {
    throw new Error('Missing STRAVA_CLIENT_ID / STRAVA_CLIENT_SECRET / STRAVA_REFRESH_TOKEN');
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
  });
  if (!res.ok) throw new Error(`Strava token refresh failed: ${res.status} ${await res.text()}`);

  const data = await res.json();
  tokenCache = { accessToken: data.access_token, expiresAt: data.expires_at };
  return tokenCache.accessToken;
}
