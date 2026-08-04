// Vercel Serverless Function — deployed-build counterpart to the rss-proxy
// dev-server plugin in vite.config.js. Plain passthrough, no secret.
export default async function handler(req, res) {
  try {
    const feedUrl = req.query.url;
    if (!feedUrl) throw new Error('Missing "url" query param');

    const upstream = await fetch(feedUrl, { headers: { 'User-Agent': 'Mozilla/5.0' } });
    res
      .status(upstream.status)
      .setHeader('Content-Type', upstream.headers.get('content-type') || 'application/xml')
      .send(await upstream.text());
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}
