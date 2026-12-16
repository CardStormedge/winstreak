import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bookMargin, explainMove, sharpGap, timeline } from '../lib/moves.js';

const base = { lg: 'nfl', a: 'SF', an: '49ers', h: 'LAC', hn: 'Chargers', inj: [] };
const season = (n, avg) => ({ season: { n, avg } });

test('big early move: direction, season results, and injuries that fit', () => {
  const g = { ...base, ohs: -2.5, hs: 10.5, open: 47.5, tot: 50.5, omlh: -142, omla: 120, mlh: 488, mla: -670, inj: [
    { tm: 'h', p: 'Kimani Vidal', pos: 'RB', s: 'D', v: 1, d: '2026-12-15T12:03Z' }, { tm: 'a', p: 'Mac Jones', pos: 'QB', s: 'Q', v: 6 }] };
  const m = explainMove(g, [season(13, 10.6), season(13, -8.3)]);
  assert.equal(m.spread.d, -13); assert.equal(m.spread.to, 0);
  assert.deepEqual(m.reasons.map(r => r.k), ['Injuries', 'Season results', 'Total']);
  assert.match(m.reasons[0].t, /Chargers: Kimani Vidal .*doubtful, updated Dec 15/);
  assert.match(m.against[0].t, /Mac Jones/);
  assert.ok(m.win.open > 0.55 && m.win.now < 0.17);
});

test('a move with no news is called betting, and marked as our read', () => {
  const m = explainMove({ ...base, ohs: -3, hs: -5 });
  assert.equal(m.reasons.length, 1); assert.equal(m.reasons[0].guess, true); assert.match(m.reasons[0].t, /took the Chargers/);
});

test('no move, no story. No opening line, no guess', () => {
  assert.deepEqual(explainMove({ ...base, ohs: -3, hs: -3 }).reasons, []);
  assert.deepEqual(explainMove({ ...base, hs: -3 }).reasons, []);
});

test('weather explains a falling total and argues against a rising one', () => {
  const wx = { pr: 80, wind: 22, tmp: 30 };
  assert.equal(explainMove({ ...base, open: 47, tot: 42, wx }).reasons[0].k, 'Weather');
  assert.equal(explainMove({ ...base, open: 42, tot: 45, wx }).against[0].k, 'Weather');
  assert.equal(explainMove({ ...base, open: 47, tot: 42, wx, indoor: true }).reasons[0].k, 'Total');
});

test('sharp money compares prices, not just points', () => {
  const b = (point, home, away) => ({ spread: { point, home, away } });
  assert.ok(Math.abs(bookMargin({ point: -3, home: -110, away: -110 }, 13.5) - 3) < 0.01);
  const same = sharpGap({ pinnacle: b(11.5, -124, 110), fanduel: b(10.5, -105, -115), betmgm: b(10.5, -108, -110) }, 13.5);
  assert.ok(Math.abs(same.gap) < 0.75, 'a full point apart, but nearly the same opinion');
  assert.ok(sharpGap({ pinnacle: b(-5, -108, -104), fanduel: b(-3, -110, -110), betmgm: b(-3, -110, -110) }, 13.5).gap > 1.5);
  assert.equal(sharpGap({ fanduel: b(-3, -110, -110) }, 13.5), null);
});

test('timeline pairs each move with the news that changed with it', () => {
  const t = timeline([{ t: 1, hs: -3, tot: 44, s: { 'a|Star QB': 'Q' } }, { t: 2, hs: -6.5, tot: 44, s: { 'a|Star QB': 'O' } }, { t: 3, hs: -6.5, tot: 41, s: { 'a|Star QB': 'O' } }], base);
  assert.equal(t.length, 2); assert.deepEqual(t[0].news, []); assert.deepEqual(t[0].total, { from: 44, to: 41 });
  assert.match(t[1].news[0], /Star QB \(SF\) went from questionable to out/);
  assert.deepEqual(timeline(undefined, base), []);
});
