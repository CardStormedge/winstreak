// Why did the line move? Compares the opening line with the current one and lines it up with what
// we actually know: dated injury reports, weather, season results, and Pinnacle against regular books.
// It never claims to know who bet what. WinStreak has no feed of bet or money percentages.
import { LEAGUE } from './sim.js';

const CHANCE = { O: 1, D: 0.8, Q: 0.45, DTD: 0.35, P: 0.1 };
const WORD = { O: 'out', D: 'doubtful', Q: 'questionable', DTD: 'day-to-day', P: 'probable' };
const f1 = x => String(Math.round(Math.abs(x) * 10) / 10);
const imp = o => (o < 0 ? -o / (-o + 100) : 100 / (o + 100));
const ok = Number.isFinite;
const phi = z => { const t = 1 / (1 + 0.2316419 * Math.abs(z)), d = 0.3989423 * Math.exp(-z * z / 2), p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274)))); return z > 0 ? 1 - p : p; };
const probit = p => { let lo = -4, hi = 4; for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (phi(m) < p) lo = m; else hi = m; } return (lo + hi) / 2; };
const day = t => new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

// A spread and its two prices -> the home margin that book really expects. +11.5 at -124 and +10.5
// at -105 can be the same opinion, so comparing the points alone would mislead.
export function bookMargin(sp, sd) {
  if (!sp || !ok(sp.point) || !ok(sp.home) || !ok(sp.away)) return null;
  const h = imp(sp.home), a = imp(sp.away);
  return -sp.point + sd * probit(h / (h + a));
}

// Pinnacle's side against the middle of the regular books. Positive = Pinnacle likes the home team more.
export function sharpGap(books, sd) {
  const pin = bookMargin(books?.pinnacle?.spread, sd);
  const rest = Object.entries(books || {}).filter(([k]) => k !== 'pinnacle' && k !== 'circasports').map(([, b]) => bookMargin(b.spread, sd)).filter(ok).sort((x, y) => x - y);
  if (pin == null || rest.length < 2) return null;
  const n = rest.length, mid = n % 2 ? rest[n >> 1] : (rest[n / 2 - 1] + rest[n / 2]) / 2;
  return { pin, rest: mid, gap: pin - mid };
}

// g: the game. S: [away, home] season splits from teamSplits (optional).
export function explainMove(g, S = []) {
  const L = LEAGUE[g.lg], T = [g.an || g.a, g.hn || g.h], out = { spread: null, total: null, win: null, reasons: [], against: [], money: null };
  const name = i => `the ${T[i]}`;
  if (ok(g.ohs) && ok(g.hs) && L.kind !== 'hk') { const d = g.ohs - g.hs; out.spread = { open: g.ohs, now: g.hs, d, to: d > 0 ? 1 : d < 0 ? 0 : null }; }
  if (ok(g.open) && ok(g.tot)) out.total = { open: g.open, now: g.tot, d: g.tot - g.open };
  if ([g.omlh, g.omla, g.mlh, g.mla].every(ok)) { const p = (h, a) => imp(h) / (imp(h) + imp(a)); out.win = { open: p(g.omlh, g.omla), now: p(g.mlh, g.mla) }; }

  // Hockey has no moving spread, so read the win chance instead (4 points of win chance ~ a real move).
  const s = out.spread, dir = s ? s.d : L.kind === 'hk' && out.win ? (out.win.now - out.win.open) * 12 : 0, big = Math.abs(dir) >= 0.5, to = dir > 0 ? 1 : 0;
  let explained = 0;
  const hurt = (g.inj || []).filter(x => (x.v || 0) >= 0.5 && x.s !== 'P').map(x => ({ ...x, w: x.v * (x.po ?? CHANCE[x.s] ?? 0.3) })).sort((x, y) => y.w - x.w);
  const list = a => a.slice(0, 3).map(x => `${x.p}${x.pos ? ` (${x.pos})` : ''} is ${WORD[x.s] || 'questionable'}${x.d ? `, updated ${day(x.d)}` : ''}`).join('. ') + '.';
  if (big) {
    const mine = hurt.filter(x => (x.tm === 'h' ? 1 : 0) !== to), other = hurt.filter(x => (x.tm === 'h' ? 1 : 0) === to), sum = a => a.reduce((t, x) => t + x.w, 0);
    if (sum(mine) >= 0.5) { explained += sum(mine); out.reasons.push({ k: 'Injuries', t: `${T[1 - to]}: ${list(mine)}` }); }
    if (sum(other) >= 1) out.against.push({ k: 'Injuries', t: `${T[to]}: ${list(other)} That would pull it back, and the line moved their way anyway.` });
    const a = S[0]?.season, h = S[1]?.season;
    if (s && L.kind === 'fb' && Math.abs(dir) >= 3 && a?.n >= 3 && h?.n >= 3 && Math.sign(h.avg - a.avg) === Math.sign(dir) && Math.abs(h.avg - a.avg) >= 3) {
      explained = Math.abs(dir); const say = (i, r) => `${name(i)} ${r.avg >= 0 ? 'win' : 'lose'} by ${f1(r.avg)} a game`;
      out.reasons.push({ k: 'Season results', t: `On average, ${say(to, S[to].season)} and ${say(1 - to, S[1 - to].season)}. Football lines can open weeks or months early, and a move this big usually means the teams turned out different than expected.` });
    }
  }
  const tot = out.total;
  if (tot && Math.abs(tot.d) >= 1) {
    const w = g.wx || {}, bad = !g.indoor && L.kind === 'fb' ? [w.pr >= 45 && `${Math.round(w.pr)}% chance of rain or snow`, w.wind >= 15 && `${Math.round(w.wind)} mph wind`, ok(w.tmp) && w.tmp <= 25 && `${Math.round(w.tmp)}°`].filter(Boolean) : [];
    if (bad.length) (tot.d < 0 ? out.reasons : out.against).push({ k: 'Weather', t: tot.d < 0 ? `${bad.join(', ')}. That means fewer points, and the total came down ${f1(tot.d)}.` : `${bad.join(', ')} should mean fewer points, but the total went up ${f1(tot.d)} anyway.` });
    else out.reasons.push({ k: 'Total', t: `The total went ${tot.d > 0 ? 'up' : 'down'} ${f1(tot.d)} and weather doesn't explain it. That points to betting on the ${tot.d > 0 ? 'Over' : 'Under'} or to how these teams have been scoring.` });
  }
  const left = Math.abs(dir) - explained;
  if (big && (s ? left >= 1 : explained === 0)) out.reasons.push({ k: 'Money', guess: true, t: `${explained ? 'The news covers only part of this move' : 'No injury report explains this move'}. That usually means bettors took ${name(to)} and the books moved the number.` });
  const sg = L.kind === 'hk' ? null : sharpGap(g.mk?.books, L.sd);
  if (sg) { const i = sg.gap > 0 ? 1 : 0; out.money = { ...sg, side: Math.abs(sg.gap) >= 0.75 ? i : null, t: Math.abs(sg.gap) >= 0.75 ? `Pinnacle, where professionals bet the most, is ${f1(sg.gap)} points higher on ${name(i)} than the regular books. That's a sign the sharper money likes ${name(i)}.` : 'Pinnacle and the regular books are within a point of each other, so there is no sign of sharp money leaning one way.' }; }
  return out;
}

// Line changes this phone has seen, each with the news that changed at the same time.
export function timeline(snaps, g) {
  const out = [], T = { h: g.h, a: g.a };
  for (let i = 1; i < (snaps || []).length; i++) {
    const p = snaps[i - 1], c = snaps[i], news = [], what = [];
    if (ok(p.hs) && ok(c.hs) && p.hs !== c.hs) what.push({ d: p.hs - c.hs, from: p.hs, to: c.hs });
    const tot = ok(p.tot) && ok(c.tot) && p.tot !== c.tot ? { from: p.tot, to: c.tot } : null;
    if (!what.length && !tot) continue;
    for (const [k, v] of Object.entries(c.s || {})) if (p.s?.[k] !== v) { const [tm, who] = k.split('|'); news.push(`${who} (${T[tm]}) ${p.s?.[k] ? `went from ${WORD[p.s[k]]} to ${WORD[v]}` : `listed ${WORD[v]}`}`); }
    for (const k of Object.keys(p.s || {})) if (!c.s?.[k]) { const [tm, who] = k.split('|'); news.push(`${who} (${T[tm]}) off the injury report`); }
    if (ok(p.pr) && ok(c.pr) && Math.abs(c.pr - p.pr) >= 20) news.push(`rain chance went from ${Math.round(p.pr)}% to ${Math.round(c.pr)}%`);
    out.push({ t: c.t, spread: what[0] || null, total: tot, news });
  }
  return out.reverse();
}
