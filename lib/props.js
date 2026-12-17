// WinStreak player props: turns ESPN's prop lines and game logs into one tidy list per game.
// Pure functions only, so test/props.test.js can run them without the network.

// ESPN's prop type names. Anything not listed here (halves, longest catch, milestones) is skipped.
const TYPES = {
  nfl: [
    [/^total passing yards\b/i, 'passYds'], [/^total passing touchdowns\b/i, 'passTD'],
    [/^total rushing yards\b/i, 'rushYds'], [/^total (rushing attempts|rush attempts|carries)\b/i, 'rushAtt'],
    [/^total receiving yards\b/i, 'recYds'], [/^total receptions\b/i, 'rec'],
    [/^any ?time touchdown scorer\b/i, 'anyTD'],
  ],
  nba: [
    [/^total points$/i, 'pts'], [/^total rebounds$/i, 'reb'], [/^total assists$/i, 'ast'],
    [/^total (3-?point|three-?point|threes|3pt)[a-z -]*$/i, 'tpm'],
  ],
};
export const statOf = (lg, name) => {
  const n = String(name || '').replace(/\s*\(incl\. overtime\)\s*/i, '').trim();
  return (TYPES[lg] || []).find(([re]) => re.test(n))?.[1] || null;
};

const num = v => { const n = parseFloat(v); return Number.isFinite(n) ? n : null; };
const price = it => { const n = num(String(it.odds?.american?.value ?? '').replace(/^even$/i, '100')); return n != null && Math.abs(n) >= 100 ? n : null; };
const pidOf = it => String(it.athlete?.$ref || '').match(/athletes\/(\d+)/)?.[1] || null;

// ESPN lists each over/under twice, Over first and Under second. Prices are used only when both sides are there.
export function pairProps(items, lg) {
  const by = new Map();
  for (const it of items || []) {
    const stat = statOf(lg, it.type?.name), pid = pidOf(it);
    if (!stat || !pid) continue;
    const k = pid + stat;
    if (!by.has(k)) by.set(k, { pid, stat, rows: [] });
    by.get(k).rows.push(it);
  }
  return [...by.values()].map(({ pid, stat, rows }) => {
    if (stat === 'anyTD') return { pid, stat, line: 0.5, open: null, over: price(rows[0]), under: null };
    const line = num(rows[0].current?.target?.value);
    if (line == null) return null;
    const same = rows.length === 2 && num(rows[1].current?.target?.value) === line, a = price(rows[0]), b = price(rows[1] || {});
    const both = same && a != null && b != null;
    return { pid, stat, line, open: num(rows[0].open?.target?.value), over: both ? a : null, under: both ? b : null };
  }).filter(Boolean);
}

// Where each stat sits in a game log row. Football goes by name, basketball by column label.
const COL = {
  passYds: 'passingYards', passTD: 'passingTouchdowns', rushYds: 'rushingYards', rushAtt: 'rushingAttempts', recYds: 'receivingYards', rec: 'receptions',
  pts: 'PTS', reb: 'REB', ast: 'AST', tpm: '3PT',
};
// Newest game first. Preseason, tonight's game and games he didn't play are left out.
export function logValues(log, stat, skipId) {
  const names = log?.names || [], labels = (log?.labels || []).map(x => String(x).toUpperCase());
  const at = c => { const i = names.indexOf(c); return i >= 0 ? i : labels.indexOf(c); };
  const cols = stat === 'anyTD' ? ['rushingTouchdowns', 'receivingTouchdowns'].map(c => names.indexOf(c)).filter(i => i >= 0) : [at(COL[stat])];
  if (!cols.length || cols[0] < 0) return [];
  const min = labels.indexOf('MIN'), rows = [], seen = new Set();
  for (const s of log.seasonTypes || []) {
    if (/preseason|all-star/i.test(s.displayName || '')) continue;
    for (const c of s.categories || []) for (const e of c.events || []) {
      if (seen.has(e.eventId) || String(e.eventId) === String(skipId)) continue;
      seen.add(e.eventId);
      if (min >= 0 && !(num(e.stats?.[min]) > 0)) continue;
      const v = cols.map(i => num(String(e.stats?.[i] ?? '').split('-')[0])).filter(x => x != null);
      if (!v.length) continue;
      const g = log.events?.[e.eventId] || {};
      rows.push({ v: v.reduce((a, b) => a + b, 0), d: g.gameDate || '', o: `${g.atVs === '@' ? '@' : 'vs'} ${g.opponent?.abbreviation || ''}`.trim() });
    }
  }
  return rows.sort((a, b) => (a.d < b.d ? 1 : a.d > b.d ? -1 : 0)).slice(0, 25);
}

const erf = x => { const t = 1 / (1 + 0.3275911 * Math.abs(x)), y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x); return x >= 0 ? y : -y; };
export const Phi = z => 0.5 * (1 + erf(z / Math.SQRT2));
const avg = a => a.length ? a.reduce((s, x) => s + x, 0) / a.length : null;
const SPREAD = { passYds: 0.28, passTD: 0.7, rushYds: 0.45, rushAtt: 0.3, recYds: 0.55, rec: 0.45, pts: 0.32, reb: 0.4, ast: 0.42, tpm: 0.6 };

// What his own games say. hist = how often he clears the line, recent games counting more and near misses counting partly.
// w = how far that is allowed to move the market's number. The book has already seen the same games, so it stays small.
export function history(vals, stat, line) {
  const v = vals.map(x => x.v), n = v.length;
  if (!n) return { n: 0, hist: null, w: 0, avg: null, l5: null, hit10: 0, g10: 0, sd: SPREAD[stat] ? Math.max(0.6, SPREAD[stat] * line) : 1 };
  const m = avg(v), raw = n > 2 ? Math.sqrt(v.reduce((s, x) => s + (x - m) ** 2, 0) / (n - 1)) : 0;
  const base = SPREAD[stat] ? Math.max(0.6, SPREAD[stat] * line) : 1, sd = (raw * n + base * 6) / (n + 6);
  const last = v.slice(0, 10), w = 0.5 * n / (n + 20);
  let hist;
  if (stat === 'anyTD') hist = (v.filter(x => x > 0).length + 1) / (n + 4);
  else { let s = 0, t = 0; v.forEach((x, i) => { const k = 0.93 ** i; s += k * Phi((x - line) / (0.35 * sd)); t += k; }); hist = s / t; }
  return { n, hist, w, avg: m, l5: avg(v.slice(0, 5)), hit10: last.filter(x => x > line).length, g10: last.length, sd };
}

export const imp = o => (o < 0 ? -o / (100 - o) : 100 / (100 + o));
// Chance of the Over. Starts from the two-sided price with the juice removed, then leans a little toward his own games.
export function overChance({ stat, over, under, hist, w }) {
  const fair = over != null && under != null ? imp(over) / (imp(over) + imp(under))
    : over != null ? imp(over) * (stat === 'anyTD' ? 0.92 : 0.955)
    : under != null ? 1 - imp(under) * 0.955
    : stat === 'anyTD' ? null : 0.5;
  if (fair == null) return hist;
  if (hist == null) return fair;
  return fair + Math.max(-0.06, Math.min(0.06, w * (hist - fair)));
}
// The worst American price still worth taking. costOf turns a price (as a chance) into the real break-even after fees.
export function worstPrice(p, costOf) {
  let lo = 0.02, hi = 0.97;
  if (costOf(lo) > p) return null;
  for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; costOf(m) <= p ? (lo = m) : (hi = m); }
  return lo >= 0.5 ? -Math.floor(100 * lo / (1 - lo)) : Math.ceil(100 * (1 - lo) / lo);
}
