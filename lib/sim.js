// WinStreak game simulator: the math. No network and no page code, so `npm test` can check it.
//
// How it stays honest:
//  - Every game is aimed at WinStreak's own projection (market line + power rating, injuries, rest,
//    weather) plus two small extras: time of day and recent form.
//  - The scoring rates are tuned until the average of all the simulated games lands on that projection.
//  - The replay you watch is one of those same games, so the show and the percentages can't disagree.
//
// Team order everywhere: 0 = away, 1 = home.

export const LEAGUE = {
  nfl:   { kind: 'fb', sd: 13.5, tot: 45,  hfa: 1.5,  cap: 1,   form: 4 },
  ncaaf: { kind: 'fb', sd: 16,   tot: 52,  hfa: 3,    cap: 1.2, form: 4.5, college: true },
  nba:   { kind: 'bb', sd: 12.5, tot: 228, hfa: 2.5,  cap: 1.5, qs: 4, qlen: 720,  plays: 108, three: 0.40, pull: 0.62 },
  ncaab: { kind: 'bb', sd: 11,   tot: 145, hfa: 3,    cap: 1.5, qs: 2, qlen: 1200, plays: 74,  three: 0.37, pull: 0.42 },
  nhl:   { kind: 'hk', sd: 2.3,  tot: 6.1, hfa: 0.25, cap: 0.15, qs: 3, qlen: 1200, shots: 30 },
};

// Small, fast, repeatable random numbers: the same seed always plays the same game.
export function rng(seed) {
  let a = (seed * 2654435761 + 0x9e3779b9) | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const gauss = r => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(6.283185307 * r());
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const mean = a => a.reduce((s, x) => s + x, 0) / a.length;

// ---------------------------------------------------------------- how each team has played

// Kickoff slot in US Eastern time, the clock the leagues schedule by.
const etHour = t => Number(new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour: 'numeric', hourCycle: 'h23' }).format(new Date(t)));
export function slotOf(t, lg) {
  const h = etHour(t);
  if (h >= 18 || h < 4) return { k: 'night', n: 'Night games' };
  if (LEAGUE[lg]?.kind !== 'fb') return { k: 'day', n: 'Day games' };
  return h < 15 ? { k: 'early', n: 'Early games' } : { k: 'late', n: 'Late-afternoon games' };
}

// ESPN team schedule -> records and average margins, split the way bettors talk about them.
export function teamSplits(sched, teamId, when, isHome, lg) {
  const G = [];
  for (const ev of sched?.events || []) {
    const c = ev.competitions?.[0];
    if (!c?.status?.type?.completed || new Date(ev.date) >= new Date(when)) continue;
    const me = (c.competitors || []).find(x => String(x.id ?? x.team?.id) === String(teamId));
    const op = (c.competitors || []).find(x => x !== me);
    const val = x => Number(x?.score?.value ?? x?.score);
    if (!me || !op || !Number.isFinite(val(me)) || !Number.isFinite(val(op))) continue;
    G.push({ t: ev.date, m: val(me) - val(op), home: me.homeAway === 'home', neutral: !!c.neutralSite, slot: slotOf(ev.date, lg).k, leaders: me.leaders || [] });
  }
  G.sort((a, b) => new Date(a.t) - new Date(b.t));
  const rec = L => L.length ? { n: L.length, w: L.filter(g => g.m > 0).length, l: L.filter(g => g.m < 0).length, t: L.filter(g => g.m === 0).length, avg: mean(L.map(g => g.m)) } : null;
  const slot = slotOf(when, lg).k;
  return {
    season: rec(G),
    venue: rec(G.filter(g => !g.neutral && g.home === isHome)),
    slot: rec(G.filter(g => g.slot === slot)),
    last5: rec(G.slice(-5)),
    stars: starsFrom(G.slice(-5), LEAGUE[lg]?.kind),
  };
}

// The names that led this team lately. Newer games count a little more.
function starsFrom(G, kind) {
  const tally = {};
  G.forEach((g, i) => g.leaders.forEach(cat => {
    const a = cat.leaders?.[0]?.athlete, full = a?.displayName || a?.fullName;
    if (!full) return;
    const k = String(cat.name || '').toLowerCase();
    const role = kind !== 'fb' ? 'any' : /pass/.test(k) ? 'qb' : /rush/.test(k) ? 'rb' : /rec/.test(k) ? 'wr' : null;
    if (!role) return;
    const m = tally[role] = tally[role] || {}, o = m[full] = m[full] || { full, last: a.lastName || full.split(' ').slice(1).join(' ') || full, n: 0 };
    o.n += 1 + i * 0.15;
  }));
  const top = (role, n) => Object.values(tally[role] || {}).sort((a, b) => b.n - a.n).slice(0, n);
  return kind === 'fb' ? { qb: top('qb', 1), rb: top('rb', 2), wr: top('wr', 3) } : { any: top('any', 5) };
}

// Time-of-day and form nudges, in points for the HOME team. Small samples are pulled hard toward
// zero and the sum is capped, because the betting line already knows most of this.
export function extras(lg, home, away) {
  const cap = LEAGUE[lg].cap;
  const slot1 = s => s?.slot && s.season ? 0.2 * (s.slot.n / (s.slot.n + 6)) * (s.slot.avg - s.season.avg) : 0;
  const form1 = s => s?.last5 && s.season && s.season.n > 5 ? 0.1 * (s.last5.avg - s.season.avg) : 0;
  const slot = clamp(slot1(home) - slot1(away), -cap, cap);
  const form = clamp(form1(home) - form1(away), -cap * 0.75, cap * 0.75);
  return { slot, form, sum: clamp(slot + form, -cap, cap) };
}

// What the simulated games should average. `mkt` and `proj` are home margins. Anything that differs
// from the market is pulled 40% back toward it, the same rule the picks use. With no line and no
// power rating there is nothing that contains home field yet, so it is added here.
export function aim({ lg, mkt, proj, mktTot, projTot, extra = 0, blind = false }, shrink = 0.6) {
  const L = LEAGUE[lg];
  const margin = mkt != null ? mkt + shrink * (proj + extra - mkt) : proj + extra + (blind ? L.hfa : 0);
  const t0 = mktTot ?? L.tot, total = t0 + shrink * ((projTot ?? t0) - t0);
  return { margin, total };
}

// ---------------------------------------------------------------- one game

// m = { lg, eff:[away,home], tgt:{margin,total} }. rec (optional) collects what happened.
export function playGame(m, seed, rec) {
  const L = LEAGUE[m.lg];
  return (L.kind === 'fb' ? football : L.kind === 'bb' ? basketball : hockey)(m, L, rng(seed), rec);
}

function football(m, L, r, rec) {
  const s = [0, 0], day = gauss(r) * L.form / 22; // some days a team just has it
  const opening = r() < 0.5 ? 0 : 1;
  const rates = [0, 1].map(i => {
    const e = clamp(m.eff[i] + (i ? day : -day), 0.25, 5.5), fg = clamp(Math.min(0.075 * e, 0.16 - 0.012 * (e - 2)), 0.02, 0.17);
    return { fg, td: clamp((e - 3 * fg) / 6.95, 0.01, 0.85) };
  });
  const drive = (i, half, left, ot) => {
    const R = rates[i], x = r(), d = s[i] - s[1 - i], late = half === 1 && !ot;
    let res;
    if (x < R.td) res = 'TD';
    else if (x < R.td + R.fg) res = 'FG';
    else { const y = r(); res = y < 0.13 ? 'INT' : y < 0.20 ? 'FUM' : y < 0.25 ? 'MISS' : y < 0.32 ? 'DOWNS' : 'PUNT'; }
    if (late && d > 0 && left < 110) res = 'END';                                    // take a knee
    if (late && d < -3 && left < 300 && (res === 'FG' || res === 'MISS')) res = r() < 0.45 ? 'TD' : 'DOWNS'; // needs seven
    if (late && d < 0 && left < 240 && res === 'PUNT') res = 'DOWNS';
    const base = res === 'TD' ? 178 : res === 'FG' || res === 'MISS' ? 196 : res === 'END' ? left : 126;
    let dur = base * (0.55 + 0.9 * r());
    if (left < 130 && half < 2) dur = Math.min(dur, left * (0.45 + 0.7 * r()));       // two-minute drill
    if (dur >= left && res !== 'END') { if (res === 'TD' || res === 'FG') { if (r() < 0.45) dur = left; else res = 'END'; } else res = 'END'; }
    dur = Math.min(dur, left);
    let pts = 0, def = 0;
    if (res === 'TD') { const p = r(); pts = p < 0.93 ? 7 : p < 0.97 ? 6 : 8; }
    else if (res === 'FG') pts = 3;
    else if (res === 'INT' && r() < 0.07) def = 7;
    s[i] += pts; s[1 - i] += def;
    if (rec) rec.push({ team: i, half, left, after: left - dur, res, pts, def, score: [s[0], s[1]], ot: !!ot });
    return dur;
  };
  for (let half = 0; half < 2; half++) {
    let left = 1800, i = half ? 1 - opening : opening;
    while (left > 0.5) { left -= drive(i, half, left); i = 1 - i; }
  }
  if (s[0] === s[1]) {
    let i = r() < 0.5 ? 0 : 1;
    if (L.college) {
      rates.forEach(x => { x.td = Math.min(0.75, x.td * 1.9); x.fg = Math.min(0.9 - x.td, x.fg * 1.8); });
      for (let k = 0; k < 8 && s[0] === s[1]; k++) { drive(i, 2, 600, 1); drive(1 - i, 2, 600, 1); }
    } else { // each side gets the ball, then next score wins, ten minutes at most
      let left = 600;
      for (let k = 0; k < 6 && left > 0 && (k < 2 || s[0] === s[1]); k++) { left -= drive(i, 2, left, 1); i = 1 - i; }
    }
  }
  return s;
}

function basketball(m, L, r, rec) {
  const s = [0, 0], n = Math.round(L.plays * (1 + 0.035 * gauss(r))) * 2, sec = L.qs * L.qlen / n;
  let team = r() < 0.5 ? 0 : 1;
  const ft = 0.11, tov = 0.12, ftPts = ft * 1.56, live = 1 - ft - tov, base = live * (L.three * 3 * 0.36 + (1 - L.three) * 2 * 0.54);
  const poss = (k, total, q, clock, ot) => {
    // Leads pull back toward the expected margin: garbage time, subs and shooting luck evening out.
    const dev = s[1] - s[0] - m.tgt.margin * Math.min(1, k / total);
    const e = m.eff[team] + (team ? -1 : 1) * L.pull * dev / n;
    const heat = clamp((e - ftPts) / base, 0.35, 1.75), x = r();
    let type, pts = 0;
    if (x < tov) type = 'tov';
    else if (x < tov + ft) { type = 'ft'; pts = (r() < 0.78 ? 1 : 0) + (r() < 0.78 ? 1 : 0); }
    else if (r() < L.three) { type = 'three'; if (r() < 0.36 * heat) pts = 3; }
    else { type = 'two'; if (r() < 0.54 * heat) pts = 2; }
    s[team] += pts;
    if (rec) rec.push({ team, q, clock, type, pts, score: [s[0], s[1]], ot: !!ot });
    team = 1 - team;
  };
  for (let k = 0; k < n; k++) { const t = (k + 0.7) * sec, q = Math.min(L.qs - 1, Math.floor(t / L.qlen)); poss(k, n, q, Math.max(0, L.qlen - (t - q * L.qlen))); }
  for (let o = 0; s[0] === s[1] && o < 5; o++) { const c = Math.round(300 / sec / 2) * 2; for (let k = 0; k < c; k++) poss(n, n, L.qs + o, 300 * (1 - (k + 0.7) / c), 1); }
  if (s[0] === s[1]) s[r() < 0.5 ? 0 : 1]++;
  return s;
}

function hockey(m, L, r, rec) {
  const s = [0, 0], n = L.shots * 2, T = L.qs * L.qlen;
  for (let k = 0; k < n; k++) {
    const t = (k + r()) * T / n, team = r() < 0.5 ? 0 : 1, q = Math.min(2, Math.floor(t / L.qlen)), goal = r() < m.eff[team];
    if (goal) s[team]++;
    if (rec) rec.push({ team, q, clock: L.qlen - (t - q * L.qlen), type: 'shot', pts: goal ? 1 : 0, score: [s[0], s[1]] });
  }
  const d = s[1] - s[0];
  if (d !== 0 && Math.abs(d) <= 2 && r() < 0.28) { // empty net
    const team = d > 0 ? 1 : 0; s[team]++;
    if (rec) rec.push({ team, q: 2, clock: 12 + 60 * r(), type: 'empty', pts: 1, score: [s[0], s[1]] });
  }
  if (d === 0) {
    const team = r() < 0.5 + 0.35 * (m.eff[1] - m.eff[0]) / (m.eff[0] + m.eff[1]) ? 1 : 0; s[team]++;
    if (rec) rec.push({ team, q: 3, clock: 300 * r(), type: 'shot', pts: 1, score: [s[0], s[1]], ot: true });
  }
  return s;
}

// ---------------------------------------------------------------- thousands of games

const scale0 = lg => { const L = LEAGUE[lg]; return L.kind === 'fb' ? 11 : L.kind === 'bb' ? L.plays : L.shots; };
function batch(m, n) { const a = new Int16Array(n), h = new Int16Array(n); for (let i = 0; i < n; i++) { const s = playGame(m, i + 1); a[i] = s[0]; h[i] = s[1]; } return { n, a, h }; }
const avg = x => { let t = 0; for (const v of x) t += v; return t / x.length; };

// Tune the scoring rates until the games average the target, then keep the last batch.
// pWin (hockey) aims at a win chance instead, because hockey is priced on the moneyline.
// `pause` lets the page breathe between rounds.
export async function simulate(lg, tgt, { n = 10000, pWin = null, pause = null } = {}) {
  const floor = tgt.total * 0.12;
  let margin = clamp(tgt.margin, -(tgt.total - 2 * floor), tgt.total - 2 * floor);
  const k0 = scale0(lg), want = () => [Math.max(floor, (tgt.total - margin) / 2), Math.max(floor, (tgt.total + margin) / 2)];
  const m = { lg, tgt: { margin, total: tgt.total }, eff: want().map(x => x / k0) };
  let b;
  for (const size of [1500, 2500, n, n, n]) {
    b = batch(m, Math.min(size, n));
    if (pause) await pause();
    if (pWin != null) { const w = summarize(b).win[1]; margin += (pWin - w) * 4; m.tgt.margin = margin; }
    const w = want(), got = [avg(b.a), avg(b.h)];
    if (b.n === n && pWin == null && Math.abs(got[0] - w[0]) < 0.06 && Math.abs(got[1] - w[1]) < 0.06) break;
    if (b.n === n && pWin != null && Math.abs(summarize(b).win[1] - pWin) < 0.006 && Math.abs(got[0] + got[1] - tgt.total) < 0.08) break;
    // Basketball's pull toward the expected margin fights a straight ratio, so nudge by the miss instead.
    m.eff = m.eff.map((e, i) => Math.max(0.002, e + (w[i] - got[i]) / k0));
  }
  // The last batch must come from the final rates, so replays match the percentages.
  b = batch(m, n);
  return { m, b, sum: summarize(b) };
}

export function summarize(b) {
  const { n, a, h } = b, D = new Int16Array(n);
  let wa = 0, wh = 0, close = 0;
  for (let i = 0; i < n; i++) { const d = h[i] - a[i]; D[i] = d; if (d > 0) wh++; else if (d < 0) wa++; if (Math.abs(d) <= 8) close++; }
  const S = D.slice().sort();
  return { n, win: [wa / n, wh / n], tie: (n - wa - wh) / n, avg: [avg(a), avg(h)], margin: avg(D), median: S[n >> 1], q1: S[n >> 2], q3: S[(3 * n) >> 2], close: close / n };
}

// Chance a bet wins, with pushes thrown out (you get the stake back). line is that side's number.
export function betProb(b, type, side, line) {
  let w = 0, l = 0;
  for (let i = 0; i < b.n; i++) {
    const d = b.h[i] - b.a[i];
    const v = type === 'Total' ? (side === 'over' ? 1 : -1) * (b.a[i] + b.h[i] - line) : (side === 'home' ? d : -d) + (type === 'Spread' ? line : 0);
    if (v > 0) w++; else if (v < 0) l++;
  }
  return w + l ? w / (w + l) : 0.5;
}

// Same chance, with the lean removed that comes only from lopsided scoring (a few blowouts and
// shootouts drag the average above the middle, which would fake an "Under" edge in every game).
// If the line equals what the games were aimed at, this is exactly a coin flip.
export function fairProb(b, type, side, line, target) {
  const lo = Math.floor(target * 2) / 2, f = (target - lo) * 2, at = x => betProb(b, type, side, x);
  const mid = at(lo) * (1 - f) + at(lo + 0.5) * f;
  return clamp(betProb(b, type, side, line) - (mid - 0.5), 0.01, 0.99);
}

// The seed whose final score sits closest to the middle of all the games: the "most likely script".
export function typicalSeed(b) {
  const s = summarize(b), fav = s.win[1] >= s.win[0] ? 1 : -1, tot = s.avg[0] + s.avg[1];
  let best = 1, miss = Infinity; const near = new Map();
  for (let i = 0; i < b.n; i++) {
    const d = b.h[i] - b.a[i]; if (Math.sign(d) !== fav) continue;
    const e = Math.abs(d - s.margin) + 0.6 * Math.abs(b.a[i] + b.h[i] - tot);
    if (e < miss) { miss = e; best = i + 1; }
    if (tot < 90 && e < 2.5) { const k = b.a[i] * 1000 + b.h[i], x = near.get(k) || { n: 0, seed: i + 1 }; x.n++; near.set(k, x); }
  }
  // Football scores clump (20-17 happens, 19-18 rarely does), so take the most common nearby score.
  if (near.size) best = [...near.values()].sort((x, y) => y.n - x.n)[0].seed;
  return best;
}

// Histogram of home margins for the chart.
export function marginBins(b, size) {
  const m = new Map();
  for (let i = 0; i < b.n; i++) { const k = Math.floor((b.h[i] - b.a[i]) / size) * size; m.set(k, (m.get(k) || 0) + 1); }
  const keys = [...m.keys()], lo = Math.min(...keys), hi = Math.max(...keys), out = [];
  for (let k = lo; k <= hi; k += size) out.push({ from: k, n: m.get(k) || 0 });
  return out;
}

// ---------------------------------------------------------------- the story of one game

// Plays inside each football drive, built so the drive ends exactly how the game said it did.
export function footballPlays(drives, seed, { wet = false, college = false } = {}) {
  const r = rng(seed + 7e6), out = [];
  const natural = (start, boost) => {
    let y = start, d = 1, t = 10; const P = [];
    for (let k = 0; k < 24; k++) {
      if (d === 4) { if (100 - y + 17 <= 56) return { res: 'FG', P, y, d, t }; if (y < 60) return { res: 'PUNT', P, y, d, t }; }
      const pass = r() < (wet ? 0.5 : 0.58), x = r();
      let g, kind;
      if (!pass) { kind = 'run'; g = x < 0.14 ? -Math.floor(r() * 4) : Math.round(-Math.log(1 - r()) * 4.4 * boost); }
      else if (x < 0.07) { kind = 'sack'; g = -(4 + Math.floor(r() * 6)); }
      else if (x < 0.39) { kind = 'inc'; g = 0; }
      else { kind = 'pass'; g = 2 + Math.round(-Math.log(1 - r()) * 9 * boost); }
      const y1 = clamp(y + g, 2, 100);
      P.push({ kind, y0: y, y1, d, t });
      const got = y1 - y; y = y1;
      if (y >= 100) return { res: 'TD', P, y };
      if (got >= t) { d = 1; t = Math.min(10, 100 - y); }
      else if (d === 4) return { res: 'DOWNS', P, y };
      else { d++; t -= got; }
    }
    return { res: 'END', P, y };
  };
  const hunt = (want, start) => { for (let k = 0; k < 500; k++) { const x = natural(start, 1 + k / 250); if (x.res === want && (want !== 'PUNT' || x.P.length)) return x; } return null; };
  let start = 30;
  drives.forEach((D, i) => {
    if (i === 0 || drives[i - 1].half !== D.half) start = 30;
    if (D.ot && college) start = 75;
    const next = drives[i + 1], mustPunt = next && next.half === D.half && next.res === 'PUNT';
    let P, y, kick = null;
    if (D.res === 'TD') { const x = hunt('TD', start); P = x ? x.P : [{ kind: 'pass', y0: start, y1: 100, d: 1, t: Math.min(10, 100 - start) }]; y = 100; }
    else if (D.res === 'FG' || D.res === 'MISS') {
      const x = hunt('FG', start);
      if (x) ({ P, y } = x); else { const to = Math.max(start, 68); P = to > start ? [{ kind: 'pass', y0: start, y1: to, d: 1, t: 10 }] : []; for (let d = 1; d <= 3; d++) P.push({ kind: 'inc', y0: to, y1: to, d, t: Math.min(10, 100 - to) }); y = to; }
      kick = { kind: 'fg', y0: y, y1: 100, good: D.res === 'FG', dist: Math.round(100 - y + 17), d: 4 };
    } else if (D.res === 'PUNT') {
      const x = start < 60 ? hunt('PUNT', start) : null;
      if (x) ({ P, y } = x); else { P = [1, 2, 3].map(d => ({ kind: 'inc', y0: start, y1: start, d, t: 10 })); y = start; }
      kick = { kind: 'punt', y0: y, y1: Math.min(y + 36 + r() * 14, 92), d: 4 };
    } else if (D.res === 'DOWNS') {
      const x = hunt('DOWNS', start);
      if (x) ({ P, y } = x); else { const z = hunt('FG', start); if (z) { P = z.P; y = z.y; P.push({ kind: 'inc', y0: y, y1: y, d: 4, t: z.t }); } else { P = [1, 2, 3, 4].map(d => ({ kind: 'inc', y0: start, y1: start, d, t: 10 })); y = start; } }
    } else { // INT, FUM, END: the drive stops partway
      const x = natural(start, 1), cut = Math.max(1, Math.ceil(r() * (x.P.length - (x.res === 'TD' ? 1 : 0)))); P = x.P.slice(0, cut);
      if (P[P.length - 1].y1 >= 100) P = [{ kind: 'run', y0: start, y1: Math.min(99, start + 3), d: 1, t: 10 }];
      const last = P[P.length - 1]; y = last.y1;
      if (D.res === 'INT') { const at = clamp(last.y0 + 6 + r() * 20, mustPunt ? 50 : 2, 98); last.kind = 'int'; last.y1 = last.y0; last.at = at; last.back = D.def ? 0 : Math.max(mustPunt ? 50 : 1, at - r() * 14); y = last.back; }
      if (D.res === 'FUM') { if (last.kind === 'inc') last.kind = 'run'; if (mustPunt && last.y1 < 50) last.y1 = 50; last.fum = true; y = last.y1; }
    }
    const span = D.left - D.after, all = kick ? [...P, kick] : P;
    all.forEach((p, k) => { p.clock = D.left - span * (k + 0.5) / all.length; });
    const yards = Math.round((D.res === 'TD' ? 100 : P.length && P[P.length - 1].kind !== 'int' ? P[P.length - 1].y1 : P[P.length - 1]?.y0 ?? start) - start);
    out.push({ ...D, start, plays: all, yards, n: P.length });
    start = D.res === 'TD' || D.res === 'FG' || D.def ? 27 + Math.round(r() * 7)
      : D.res === 'PUNT' ? Math.round(100 - kick.y1) : D.res === 'MISS' ? Math.min(45, Math.round(107 - y)) : clamp(Math.round(100 - y), 1, 98);
  });
  return out;
}

// ---------------------------------------------------------------- what to do with it

// Which bets the one-tap slip starts with: every green one, except that a team's spread and its
// moneyline are nearly the same bet, so only the one with the bigger edge goes on.
export function slipPicks(rows) {
  const go = rows.filter(r => r.k === 'go').sort((a, b) => b.edge - a.edge), out = [];
  for (const r of go) if (r.type === 'Total' || !out.some(o => o.type !== 'Total')) out.push(r);
  return out.map(r => r.key);
}

// The sharp book's no-vig chance for this exact bet, or null if no sharp book has it. A median of
// retail books doesn't count. If the sharp line sits at another number (+11.5 when yours is +10.5),
// the simulated games say how much that difference is worth.
export function sharpProb(b, fair, type, side, line) {
  const f = fair?.[{ ML: 'ml', Spread: 'spread', Total: 'total' }[type]];
  if (!f || !Number.isFinite(f[side]) || !f.src || /median/i.test(f.src)) return null;
  if (type === 'ML') return { p: f[side], src: f.src };
  if (!Number.isFinite(f.point)) return null;
  const at = type === 'Spread' && side === 'away' ? -f.point : f.point;
  const shift = at === line ? 0 : betProb(b, type, side, line) - betProb(b, type, side, at);
  return { p: clamp(f[side] + shift, 0.001, 0.999), src: f.src };
}

// Grade the sim against the price and against WinStreak's own pick. A bet only gets the green light
// when both like the same side, so the show can never talk you into something the model passes on.
// When a sharp book (Pinnacle) has a fair price, the bet has to beat that too.
export function verdict({ simP, need, pickSide, simSide, tier, sharp = null }) {
  const edge = simP - need;
  if (pickSide !== simSide) return { k: 'split', edge, text: 'Sim and model disagree. Pass.' };
  if (tier === 'Pass' || edge < 0.01) return { k: 'pass', edge, text: edge >= 0.01 ? 'Sim likes it, the model is not sold. Pass.' : 'Not enough over the price. Pass.' };
  if (sharp && sharp.p <= need) return { k: 'sharp', edge, text: `${sharp.src} makes it ${(sharp.p * 100).toFixed(1)}%, not enough for this price. Pass.` };
  return { k: 'go', edge, text: sharp ? `Sim, model and ${sharp.src} (${(sharp.p * 100).toFixed(1)}%) all agree.` : 'Sim backs the model pick. No Pinnacle price to check.' };
}
