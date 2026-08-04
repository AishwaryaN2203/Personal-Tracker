// Vercel Serverless Function — deployed-build counterpart to the
// airtable-proxy dev-server plugin in vite.config.js. The [table] filename
// is Vercel's dynamic-route convention: a request to /api/airtable/Fable
// lands here with req.query.table === "Fable".
export default async function handler(req, res) {
  try {
    const { AIRTABLE_TOKEN, AIRTABLE_BASE_ID } = process.env;
    if (!AIRTABLE_TOKEN || !AIRTABLE_BASE_ID) {
      throw new Error('Missing AIRTABLE_TOKEN / AIRTABLE_BASE_ID');
    }

    const { table } = req.query;
    const url = `https://api.airtable.com/v0/${AIRTABLE_BASE_ID}/${encodeURIComponent(table)}`;
    const headers = { Authorization: `Bearer ${AIRTABLE_TOKEN}`, 'Content-Type': 'application/json' };

    let upstream;
    if (req.method === 'GET') {
      upstream = await fetch(url, { headers });
    } else if (req.method === 'POST') {
      upstream = await fetch(url, { method: 'POST', headers, body: JSON.stringify(req.body) });
    } else {
      res.status(405).json({ error: 'Method not allowed' });
      return;
    }

    res.status(upstream.status).setHeader('Content-Type', 'application/json').send(await upstream.text());
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}
