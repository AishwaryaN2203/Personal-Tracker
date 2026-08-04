// Vercel Serverless Function — the deployed-build counterpart to the
// strava-proxy dev-server plugin in vite.config.js. Same route
// (/api/strava/activities), same shared token logic, different runtime:
// this one runs when the app is actually deployed, since Vite's
// configureServer plugins only run under `vite dev`, never in a static build.
import { getStravaAccessToken } from '../../server/lib/strava-token.js';

export default async function handler(req, res) {
  try {
    const accessToken = await getStravaAccessToken(process.env);
    const perPage = req.query.per_page || 30;
    const upstream = await fetch(
      `https://www.strava.com/api/v3/athlete/activities?per_page=${encodeURIComponent(perPage)}`,
      { headers: { Authorization: `Bearer ${accessToken}` } }
    );
    res.status(upstream.status).setHeader('Content-Type', 'application/json').send(await upstream.text());
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}
