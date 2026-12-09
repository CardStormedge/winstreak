// WinStreak odds feed (Vercel serverless function, Node 18+).
// Pulls every game's lines from The Odds API, strips out the juice, and returns
// the fair (no-vig) price plus the best price at each retail book.
//
// Required env var (Vercel → Project → Settings → Environment Variables):
//   ODDS_API_KEY         from the-odds-api.com
// Optional:
//   ODDS_CACHE_SECONDS   how long Vercel reuses one answer per league (default 600, minimum 60).
//                        Each fresh pull costs 3 credits per league (3 markets × 1 region).
//   ODDS_LEAGUES         optional comma list of leagues that may use credits, e.g. "nfl,nba".
//                        Other leagues get no fair-price row. Leave it out to allow all six.
//
// GET /api/odds?lg=nfl  (nfl, nba, ncaaf, ncaab, nhl, mlb)
import { summarize, SHARP, RETAIL } from '../lib/fair.js';

const SPORT = {
  nfl: 'americanfootball_nfl',
  ncaaf: 'americanfootball_ncaaf',
  nba: 'basketball_nba',
  ncaab: 'basketball_ncaab',
  nhl: 'icehockey_nhl',
  mlb: 'baseball_mlb',
};
// Up to 10 books bill as one region; Pinnacle sits in the EU region, so naming books is cheaper than regions=us,eu.
const BOOKS = [...SHARP, ...RETAIL].join(',');

export default async function handler(req, res) {
  const key = process.env.ODDS_API_KEY;
  const lg = String(req.query.lg || '').toLowerCase();
  if (!key) return res.status(503).json({ error: 'Odds feed is off: add ODDS_API_KEY in Vercel.' });
  const sport = SPORT[lg];
  if (!sport) return res.status(400).json({ error: 'Unknown league. Use nfl, nba, ncaaf, ncaab, nhl or mlb.' });
  const allow = String(process.env.ODDS_LEAGUES || '').toLowerCase().split(',').map(x => x.trim()).filter(Boolean);
  if (allow.length && !allow.includes(lg)) return res.status(204).end();

  const url = `https://api.the-odds-api.com/v4/sports/${sport}/odds/?apiKey=${encodeURIComponent(key)}`
    + `&bookmakers=${BOOKS}&markets=h2h,spreads,totals&oddsFormat=american`;
  try {
    const r = await fetch(url);
    const data = await r.json().catch(() => null);
    if (!r.ok) {
      const status = r.status === 401 ? 502 : r.status;
      return res.status(status).json({ error: data?.message || `Odds API error ${r.status}` });
    }
    const ttl = Math.max(60, Number(process.env.ODDS_CACHE_SECONDS) || 600);
    res.setHeader('Cache-Control', `s-maxage=${ttl}, stale-while-revalidate=${ttl * 2}`);
    res.status(200).json({
      lg,
      at: new Date().toISOString(),
      creditsLeft: r.headers.get('x-requests-remaining'),
      games: (Array.isArray(data) ? data : []).map(summarize),
    });
  } catch (e) {
    res.status(502).json({ error: 'Could not reach the odds feed.' });
  }
}
