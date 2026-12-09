// The visitor's current local weather, so the day sky matches the real one.
// Location comes from Vercel's IP headers (city level, never stored). Weather is
// from Open-Meteo, which needs no key. Falls back to Orange Beach, AL.
//
// GET /api/sky -> { city, region, temp, kind, label, isDay, cloud, wind }
import { skyReply } from '../lib/sky.js';

const HOME = { lat: 30.29, lon: -87.57, city: 'Orange Beach', region: 'AL' };

export default async function handler(req, res) {
  const h = (k) => {
    const v = req.headers[k];
    return v ? decodeURIComponent(String(v)) : '';
  };
  const lat = parseFloat(h('x-vercel-ip-latitude'));
  const lon = parseFloat(h('x-vercel-ip-longitude'));
  const known = Number.isFinite(lat) && Number.isFinite(lon);
  const place = known
    ? { lat, lon, city: h('x-vercel-ip-city'), region: h('x-vercel-ip-country-region') }
    : HOME;

  const url = 'https://api.open-meteo.com/v1/forecast'
    + `?latitude=${place.lat.toFixed(2)}&longitude=${place.lon.toFixed(2)}`
    + '&current=temperature_2m,weather_code,cloud_cover,is_day,wind_speed_10m'
    + '&temperature_unit=fahrenheit&wind_speed_unit=mph&timezone=auto';

  // Each visitor gets their own city, so only their browser may cache it.
  res.setHeader('Cache-Control', 'private, max-age=900');
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(4000) });
    if (!r.ok) throw new Error('weather ' + r.status);
    const j = await r.json();
    return res.status(200).json(skyReply(place, j.current));
  } catch (e) {
    return res.status(200).json({ ...skyReply(place, {}), temp: null, error: 'Weather is unavailable right now.' });
  }
}
