// One-time helper: trades the `code` from Strava's OAuth redirect for a
// refresh_token. Run once during setup (see README), then STRAVA_REFRESH_TOKEN
// goes in .env and server/index.js takes over renewing the access token.
import 'dotenv/config';

const code = process.argv[2];
if (!code) {
  console.error('Usage: npm run strava:token -- <code>');
  process.exit(1);
}

const { STRAVA_CLIENT_ID, STRAVA_CLIENT_SECRET } = process.env;
if (!STRAVA_CLIENT_ID || !STRAVA_CLIENT_SECRET) {
  console.error('Set STRAVA_CLIENT_ID and STRAVA_CLIENT_SECRET in .env first.');
  process.exit(1);
}

const res = await fetch('https://www.strava.com/oauth/token', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    client_id: STRAVA_CLIENT_ID,
    client_secret: STRAVA_CLIENT_SECRET,
    code,
    grant_type: 'authorization_code',
  }),
});

if (!res.ok) {
  console.error(`Exchange failed: ${res.status} ${await res.text()}`);
  process.exit(1);
}

const data = await res.json();
console.log('\nAdd this to your .env:\n');
console.log(`STRAVA_REFRESH_TOKEN=${data.refresh_token}\n`);
