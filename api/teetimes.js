// GET /api/teetimes?zip=02139&radius=20&date=2027-04-17&players=2&holes=18
//                  [&lat=..&lng=..] [&sample=1]

import { searchTeeTimes } from '../lib/search.js';
import { geocodeZip } from '../lib/geo.js';

function todayISO() {
  // Course-local date (all supported courses are US Eastern for now).
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date());
}

export default async function handler(req, res) {
  const url = new URL(req.url, 'http://localhost');
  const q = url.searchParams;

  let origin;
  if (q.get('lat') && q.get('lng')) {
    origin = { lat: Number(q.get('lat')), lng: Number(q.get('lng')), label: 'Your location' };
    if (!Number.isFinite(origin.lat) || !Number.isFinite(origin.lng)) {
      return res.status(400).json({ error: 'lat and lng must be numbers.' });
    }
  } else if (q.get('zip')) {
    try {
      origin = await geocodeZip(q.get('zip').trim());
    } catch {
      return res.status(502).json({ error: 'Could not look up that ZIP code right now. Try "Use my location".' });
    }
    if (!origin) return res.status(400).json({ error: 'That doesn’t look like a US ZIP code we can find.' });
  } else {
    return res.status(400).json({ error: 'Give a ZIP code or use your location.' });
  }

  const date = q.get('date') || todayISO();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return res.status(400).json({ error: 'Date must be YYYY-MM-DD.' });

  const radius = Math.min(Math.max(Number(q.get('radius')) || 20, 1), 60);
  const players = Math.min(Math.max(Number(q.get('players')) || 1, 1), 4);
  const holes = ['9', '18'].includes(q.get('holes')) ? q.get('holes') : 'any';
  const sample = q.get('sample') === '1';

  const result = await searchTeeTimes({ origin, radius, date, players, holes, sample });
  res.setHeader('Cache-Control', 'no-store');
  return res.status(200).json({ ...result, origin });
}
