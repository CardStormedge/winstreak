import test from 'node:test';
import assert from 'node:assert/strict';
import { statOf, pairProps, logValues, history, overChance, worstPrice, imp } from '../lib/props.js';

const it = (pid, name, line, am, open = line) => ({ athlete: { $ref: `http://x/seasons/2026/athletes/${pid}?lang=en` }, type: { name }, ...(am ? { odds: { american: { value: am } } } : {}), current: line == null ? {} : { target: { value: line } }, open: line == null ? {} : { target: { value: open } } });

test('only full-game stats we can grade are kept', () => {
  assert.equal(statOf('nfl', 'Total Receiving Yards (incl. overtime)'), 'recYds');
  assert.equal(statOf('nfl', 'Total Rushing Plus Receiving Yards (incl. overtime)'), null);
  assert.equal(statOf('nfl', '1st Half Total Receiving Yards'), null);
  assert.equal(statOf('nfl', 'First Touchdown Scorer'), null);
  assert.equal(statOf('nfl', 'Anytime Touchdown Scorer'), 'anyTD');
  assert.equal(statOf('nba', 'Total Rebounds'), 'reb');
  assert.equal(statOf('nba', 'Total Points, Rebounds and Assists'), null);
});
test('pairs merge, and prices need both sides', () => {
  const [a] = pairProps([it(1, 'Total Points', 9.5, '-122'), it(1, 'Total Points', 9.5, '-104')], 'nba');
  assert.deepEqual([a.line, a.over, a.under], [9.5, -122, -104]);
  const [b] = pairProps([it(2, 'Total Receiving Yards (incl. overtime)', 32.5, null, 34.5), it(2, 'Total Receiving Yards (incl. overtime)', 32.5, null, 34.5)], 'nfl');
  assert.deepEqual([b.line, b.open, b.over, b.under], [32.5, 34.5, null, null]);
  assert.equal(pairProps([it(3, 'Total Points', 9.5, '-122')], 'nba')[0].over, null);
  assert.equal(pairProps([it(3, 'Total Points', null, null)], 'nba').length, 0);
});
test('game log: newest first, skips preseason, tonight and games he sat', () => {
  const log = { names: ['a', 'b', 'c'], labels: ['MIN', '3PT', 'PTS'], events: { 1: { gameDate: '2026-12-01', atVs: '@', opponent: { abbreviation: 'BOS' } }, 2: { gameDate: '2026-12-05' }, 3: { gameDate: '2026-12-07' }, 4: { gameDate: '2026-12-09' } },
    seasonTypes: [{ displayName: '2026-27 Regular Season', categories: [{ events: [{ eventId: '1', stats: ['30', '2-7', '18'] }, { eventId: '2', stats: ['33', '4-9', '25'] }, { eventId: '3', stats: ['0', '0-0', '0'] }, { eventId: '4', stats: ['9', '1-1', '3'] }] }] }, { displayName: '2026-27 Preseason', categories: [{ events: [{ eventId: '9', stats: ['20', '1-2', '9'] }] }] }] };
  assert.deepEqual(logValues(log, 'pts', 4).map(x => x.v), [25, 18]);
  assert.deepEqual(logValues(log, 'tpm', 4).map(x => x.v), [4, 2]);
  assert.equal(logValues(log, 'pts', 4)[1].o, '@ BOS');
});
test('football log: real McCaffrey rows', () => {
  const log = { names: ['rushingAttempts', 'rushingYards', 'x', 'rushingTouchdowns', 'y', 'receptions', 't', 'receivingYards', 'z', 'receivingTouchdowns'], labels: [], events: {}, seasonTypes: [{ displayName: '2026 Regular Season', categories: [{ events: [{ eventId: '1', stats: ['16', '69', '4.3', '0', '11', '3', '4', '37', '12.3', '0'] }, { eventId: '2', stats: ['15', '95', '6.3', '0', '39', '5', '8', '43', '8.6', '1'] }] }] }] };
  assert.deepEqual(logValues(log, 'recYds').map(x => x.v), [37, 43]);
  assert.deepEqual(logValues(log, 'anyTD').map(x => x.v), [0, 1]);
  assert.deepEqual(logValues(log, 'passYds'), []);
});
test('his games lean the number, never run it', () => {
  const hot = history(Array(12).fill({ v: 90 }), 'recYds', 50), cold = history(Array(12).fill({ v: 10 }), 'recYds', 50);
  const up = overChance({ stat: 'recYds', ...hot }), dn = overChance({ stat: 'recYds', ...cold });
  assert.ok(up > 0.5 && up <= 0.5601 && dn < 0.5 && dn >= 0.4399, `${up} ${dn}`);
  const none = history([], 'pts', 20);
  assert.equal(overChance({ stat: 'pts', over: -110, under: -110, ...none }), 0.5);
});
test('juice comes out of a two-sided price', () => {
  const p = overChance({ stat: 'reb', over: 122, under: -162, hist: null, w: 0 });
  assert.ok(Math.abs(p - imp(122) / (imp(122) + imp(-162))) < 1e-9 && p < 0.45);
});
test('worst price worth taking breaks even, not better', () => {
  const cost = P => P + 0.03 * P * (1 - P), o = worstPrice(0.55, cost);
  assert.ok(o < -110 && o > -125, String(o));
  assert.ok(cost(imp(o)) <= 0.55 && cost(imp(o - 2)) > 0.55);
  assert.ok(worstPrice(0.3, cost) > 200);
});
test('handler joins lines, rosters and logs, and rejects odd input', async () => {
  const { default: handler } = await import('../api/props.js'), real = globalThis.fetch, seen = [];
  const J = o => ({ ok: true, status: 200, json: async () => o });
  globalThis.fetch = async u => { seen.push(u);
    if (u.includes('propBets')) return J({ items: [it(7, 'Total Points', 20.5, '-110'), it(7, 'Total Points', 20.5, '-110'), it(8, 'Total Points', 5.5, '-110'), it(99, 'Total Points', 5.5, '-110')] });
    if (u.includes('/roster')) return J({ athletes: u.includes('/5/') ? [{ id: '7', displayName: 'A Guard', jersey: '3', position: { abbreviation: 'G' } }] : [{ items: [{ id: '8', displayName: 'B Center', injuries: [{ status: 'Day-To-Day' }] }] }] });
    if (u.includes('/8/gamelog')) return { ok: false, status: 500 };
    return J({ names: [], labels: ['MIN', 'PTS'], events: {}, seasonTypes: [{ displayName: 'x', categories: [{ events: [{ eventId: '1', stats: ['30', '26'] }] }] }] }); };
  const call = async q => { const r = { h: {}, setHeader(k, v) { this.h[k] = v; }, status(c) { this.c = c; return this; }, json(b) { this.b = b; return this; } }; await handler({ query: q }, r); return r; };
  try {
    const r = await call({ lg: 'nba', eid: '1234', h: '5', a: '4' });
    assert.equal(r.c, 200); assert.equal(r.b.props.length, 2);
    const [a, b] = r.b.props; assert.deepEqual([a.player, a.tm, a.jersey, a.n, a.avg], ['A Guard', 'h', '3', 1, 26]); assert.deepEqual([b.player, b.tm, b.inj, b.n], ['B Center', 'a', 'Day-To-Day', 0]);
    const n = seen.length;
    for (const q of [{ lg: 'mlb', eid: '1', h: '1', a: '1' }, { lg: 'nba', eid: '1/../2', h: '1', a: '1' }, { lg: 'nba' }]) assert.equal((await call(q)).c, 400);
    assert.equal(seen.length, n);
  } finally { globalThis.fetch = real; }
});
