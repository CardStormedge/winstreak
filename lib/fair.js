// WinStreak fair-odds math: strip the book's juice out of a line and find the best price.
// Used by api/odds.js. Pure functions, no network, so they are easy to test (npm test).

// Sharp books set the "fair" price. Retail books are where users actually bet.
export const SHARP = ['pinnacle', 'circasports'];
export const RETAIL = ['draftkings', 'fanduel', 'betmgm', 'williamhill_us', 'espnbet', 'betrivers', 'fanatics', 'bovada'];

// American odds → decimal payout (stake included). -110 → 1.909, +150 → 2.5
export const dec = a => (a < 0 ? 1 + 100 / -a : 1 + a / 100);
// American odds → implied probability (juice still in). -110 → 52.4%
export const imp = a => 1 / dec(a);
// Probability → American odds. 0.58 → -138, 0.42 → +138
export const toAmerican = p => (p >= 0.5 ? -Math.round((100 * p) / (1 - p)) : Math.round((100 * (1 - p)) / p));
// Expected profit per $1 at a given price if the true probability is p. +0.05 = 5 cents per dollar.
export const ev = (p, american) => p * dec(american) - 1;

// Two-sided line → fair probabilities with the juice removed, plus the book's hold.
// -150 / +130 → { a: 0.580, b: 0.420, hold: 0.034 }
export function noVig(a, b) {
  const pa = imp(a), pb = imp(b), s = pa + pb;
  return { a: pa / s, b: pb / s, hold: 1 - 1 / s };
}

const median = xs => {
  const s = [...xs].sort((x, y) => x - y), m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

// One Odds API event → { ml, spread, total } per book, keyed by the book's key.
// spread.point is the HOME team's spread (−3 = home favored by 3).
export function readBooks(event) {
  const H = event.home_team, A = event.away_team, books = {};
  for (const bk of event.bookmakers || []) {
    const o = { title: bk.title };
    for (const m of bk.markets || []) {
      const f = n => (m.outcomes || []).find(x => x.name === n);
      if (m.key === 'h2h') {
        const h = f(H), a = f(A);
        if (h && a) o.ml = { home: h.price, away: a.price };
      } else if (m.key === 'spreads') {
        const h = f(H), a = f(A);
        if (h && a && h.point != null && a.point === -h.point) o.spread = { point: h.point, home: h.price, away: a.price };
      } else if (m.key === 'totals') {
        const ov = f('Over'), un = f('Under');
        if (ov && un && ov.point != null && ov.point === un.point) o.total = { point: ov.point, over: ov.price, under: un.price };
      }
    }
    books[bk.key] = o;
  }
  return books;
}

// Fair line for one market: the sharp book's no-vig price if it has one,
// otherwise the median no-vig price across every book at the most common point.
export function fairLine(books, mkt, [s1, s2]) {
  for (const k of SHARP) {
    const m = books[k]?.[mkt];
    if (m) {
      const nv = noVig(m[s1], m[s2]);
      return { point: m.point ?? null, [s1]: nv.a, [s2]: nv.b, src: books[k].title };
    }
  }
  let pool = Object.values(books).map(b => b[mkt]).filter(Boolean);
  if (!pool.length) return null;
  if (mkt !== 'ml') {
    const count = {};
    pool.forEach(m => (count[m.point] = (count[m.point] || 0) + 1));
    const pt = Number(Object.entries(count).sort((x, y) => y[1] - x[1] || Math.abs(x[0]) - Math.abs(y[0]))[0][0]);
    pool = pool.filter(m => m.point === pt);
  }
  const p = median(pool.map(m => noVig(m[s1], m[s2]).a));
  return { point: pool[0].point ?? null, [s1]: p, [s2]: 1 - p, src: `${pool.length}-book median` };
}

// Typical juice the user pays at retail books on this market (median hold).
export function retailJuice(books, mkt, [s1, s2]) {
  const holds = RETAIL.map(k => books[k]?.[mkt]).filter(Boolean).map(m => noVig(m[s1], m[s2]).hold);
  return holds.length ? median(holds) : null;
}

// Best price for one side among retail books. For spreads and totals only books
// at the same point count, so the price comparison is apples to apples.
export function bestPrice(books, mkt, side, point = null) {
  let out = null;
  for (const k of RETAIL) {
    const m = books[k]?.[mkt];
    if (!m || (point != null && m.point !== point)) continue;
    if (!out || dec(m[side]) > dec(out.price)) out = { price: m[side], book: books[k].title };
  }
  return out;
}

// Everything WinStreak needs about one game's market, in one small object.
export function summarize(event) {
  const books = readBooks(event);
  const SIDES = { ml: ['home', 'away'], spread: ['home', 'away'], total: ['over', 'under'] };
  const fair = {}, best = {}, juice = {};
  for (const [mkt, sides] of Object.entries(SIDES)) {
    const f = fairLine(books, mkt, sides);
    juice[mkt] = retailJuice(books, mkt, sides);
    if (!f) continue;
    fair[mkt] = f;
    best[mkt] = {};
    for (const s of sides) {
      const b = bestPrice(books, mkt, s, f.point);
      if (b) best[mkt][s] = { ...b, ev: ev(f[s], b.price) };
    }
  }
  return {
    id: event.id,
    t: event.commence_time,
    home: event.home_team,
    away: event.away_team,
    fair,
    best,
    juice,
    books,
  };
}
