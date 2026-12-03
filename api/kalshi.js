// WinStreak → Kalshi bridge (Vercel serverless function, Node 18+).
// Your Kalshi key never touches the browser: it lives in Vercel environment variables.
//
// Required env vars (Vercel → Project → Settings → Environment Variables):
//   KALSHI_KEY_ID        your API key ID from kalshi.com → Account & security → API Keys
//   KALSHI_PRIVATE_KEY   the private key PEM (paste the whole thing, BEGIN/END lines included)
//   WINSTREAK_PIN        a PIN only you know; every order must include it
// Optional:
//   KALSHI_ENV           "demo" for paper trading (recommended first), "prod" for real money (default demo)
//   KALSHI_MAX_ORDER_USD max dollars per order (default 25)
//   KALSHI_DAILY_MAX_USD max dollars of buys per day (default 100)
import crypto from 'node:crypto';

const BASES = {
  prod: 'https://external-api.kalshi.com/trade-api/v2',
  demo: 'https://external-api.demo.kalshi.co/trade-api/v2',
};
const ENV = process.env.KALSHI_ENV === 'prod' ? 'prod' : 'demo';
const BASE = process.env.KALSHI_BASE || BASES[ENV];
const MAX_ORDER = Number(process.env.KALSHI_MAX_ORDER_USD || 25);
const DAILY_MAX = Number(process.env.KALSHI_DAILY_MAX_USD || 100);
const SERIES = { nfl: 'KXNFLGAME', nba: 'KXNBAGAME', nhl: 'KXNHLGAME', mlb: 'KXMLBGAME', ncaaf: 'KXNCAAFGAME', ncaab: 'KXNCAAMBGAME' };
// ESPN code → codes Kalshi may use
const ALIAS = { JAX: ['JAC'], LAR: ['LA'], WSH: ['WAS'], NY: ['NYK'], NYK: ['NY'], GS: ['GSW'], SA: ['SAS'], NO: ['NOP'], NOP: ['NO'], UTAH: ['UTA'], SAS: ['SA'], GSW: ['GS'], PHX: ['PHO'], BKN: ['BRK'] };
const codes = c => [String(c || '').toUpperCase(), ...(ALIAS[String(c || '').toUpperCase()] || [])];

function sign(ts, method, url) {
  const path = new URL(url).pathname; // includes /trade-api/v2, no query string
  const msg = Buffer.from(ts + method + path);
  const key = crypto.createPrivateKey(String(process.env.KALSHI_PRIVATE_KEY || '').replace(/\\n/g, '\n'));
  const sig = key.asymmetricKeyType === 'ed25519'
    ? crypto.sign(null, msg, key)
    : crypto.sign('sha256', msg, { key, padding: crypto.constants.RSA_PKCS1_PSS_PADDING, saltLength: crypto.constants.RSA_PSS_SALTLEN_DIGEST });
  return sig.toString('base64');
}
async function kalshi(method, pathAndQuery, body, auth = true) {
  const url = BASE + pathAndQuery;
  const headers = { 'Content-Type': 'application/json' };
  if (auth) {
    const ts = String(Date.now());
    Object.assign(headers, { 'KALSHI-ACCESS-KEY': process.env.KALSHI_KEY_ID, 'KALSHI-ACCESS-TIMESTAMP': ts, 'KALSHI-ACCESS-SIGNATURE': sign(ts, method, url) });
  }
  const r = await fetch(url, { method, headers, body: body ? JSON.stringify(body) : undefined });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(data?.error?.message || data?.message || `Kalshi error ${r.status}`), { status: r.status });
  return data;
}
const cents = (m, f) => m[f] != null ? Number(m[f]) : m[f + '_dollars'] != null ? Math.round(Number(m[f + '_dollars']) * 100) : null;

async function findMarket({ lg, team, opp, teamName }) {
  const series = SERIES[lg];
  if (!series) throw new Error('Kalshi game markets are mapped for NFL, NBA, NHL, MLB and college only.');
  const d = await kalshi('GET', `/events?series_ticker=${series}&status=open&with_nested_markets=true&limit=200`, null, false);
  const T = codes(team), O = codes(opp), name = String(teamName || '').toLowerCase();
  for (const ev of d.events || []) {
    const et = String(ev.event_ticker || '').toUpperCase();
    if (!O.some(c => et.includes(c)) || !T.some(c => et.includes(c))) continue;
    for (const m of ev.markets || []) {
      const suffix = String(m.ticker || '').split('-').pop().toUpperCase();
      const sub = String(m.yes_sub_title || m.subtitle || '').toLowerCase();
      if (T.includes(suffix) || (name && sub.includes(name))) {
        return { ticker: m.ticker, title: ev.title || m.title, team: m.yes_sub_title || team, yes_ask: cents(m, 'yes_ask'), yes_bid: cents(m, 'yes_bid'), close: m.close_time, env: ENV };
      }
    }
  }
  return null;
}
async function spentToday() {
  const start = new Date(); start.setUTCHours(0, 0, 0, 0);
  const d = await kalshi('GET', `/portfolio/orders?min_ts=${Math.floor(start / 1000)}&limit=200`);
  return (d.orders || []).filter(o => o.action === 'buy')
    .reduce((s, o) => s + ((o.side === 'yes' ? cents(o, 'yes_price') : cents(o, 'no_price')) || 0) * (o.fill_count ?? o.initial_count ?? 0), 0) / 100;
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const q = req.query || {};
    if (req.method === 'GET' && q.action === 'find') {
      const m = await findMarket(q);
      return res.status(m ? 200 : 404).json(m || { error: 'No open Kalshi market found for this game yet.' });
    }
    if (req.method === 'GET' && q.action === 'status') {
      const ready = !!(process.env.KALSHI_KEY_ID && process.env.KALSHI_PRIVATE_KEY && process.env.WINSTREAK_PIN);
      if (!ready) return res.json({ ready, env: ENV });
      const b = await kalshi('GET', '/portfolio/balance');
      return res.json({ ready, env: ENV, balance: (b.balance ?? 0) / 100, maxOrder: MAX_ORDER, dailyMax: DAILY_MAX });
    }
    if (req.method === 'POST' && q.action === 'order') {
      const { pin, ticker, count, price } = req.body || {};
      if (!process.env.WINSTREAK_PIN || pin !== process.env.WINSTREAK_PIN) return res.status(401).json({ error: 'Wrong PIN.' });
      const n = Math.floor(Number(count)), p = Math.round(Number(price));
      if (!/^KX[A-Z0-9-]+$/i.test(String(ticker)) || !(n >= 1) || !(p >= 1 && p <= 99)) return res.status(400).json({ error: 'Bad order.' });
      const cost = (n * p) / 100;
      if (cost > MAX_ORDER) return res.status(400).json({ error: `Order is $${cost.toFixed(2)}; your per-order limit is $${MAX_ORDER}.` });
      const spent = await spentToday();
      if (spent + cost > DAILY_MAX) return res.status(400).json({ error: `Daily limit: $${spent.toFixed(2)} already spent today, limit $${DAILY_MAX}.` });
      // Fill-or-kill at your price: buy_max_cost caps the spend and the order never rests on the book.
      const o = await kalshi('POST', '/portfolio/orders', {
        ticker, side: 'yes', action: 'buy', type: 'limit', count: n, yes_price: p, buy_max_cost: n * p,
        client_order_id: 'ws-' + crypto.randomUUID(),
      });
      return res.json({ ok: true, env: ENV, order: o.order });
    }
    res.status(400).json({ error: 'Unknown action.' });
  } catch (e) {
    res.status(e.status && e.status < 500 ? e.status : 500).json({ error: e.message || 'Kalshi request failed.' });
  }
}
