import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LEAGUE, aim, betProb, extras, fairProb, footballPlays, playGame, sharpProb, simulate, slipPicks, slotOf, teamSplits, typicalSeed, verdict } from '../lib/sim.js';

const CASES = [['nfl', 3, 44], ['nfl', -10, 43.5], ['ncaaf', 7, 52], ['nba', 10.5, 231.5], ['ncaab', -6, 145]];

test('thousands of games average out to the projection', async () => {
  for (const [lg, margin, total] of CASES) {
    const { sum } = await simulate(lg, { margin, total });
    assert.ok(Math.abs(sum.margin - margin) < 0.25, `${lg} margin ${sum.margin}`);
    assert.ok(Math.abs(sum.avg[0] + sum.avg[1] - total) < 0.25, `${lg} total`);
  }
});

test('a line that matches the projection is a coin flip, so there is no fake edge', async () => {
  for (const [lg, margin, total] of CASES) {
    const { b } = await simulate(lg, { margin, total });
    assert.ok(Math.abs(fairProb(b, 'Total', 'under', total, total) - 0.5) < 0.005, lg);
    assert.ok(Math.abs(fairProb(b, 'Spread', 'home', -margin, -margin) - 0.5) < 0.005, lg);
  }
});

test('hockey is aimed at the win chance', async () => {
  const { sum } = await simulate('nhl', { margin: 0.4, total: 6 }, { pWin: 0.57 });
  assert.ok(Math.abs(sum.win[1] - 0.57) < 0.01);
});

test('with equal teams and no line, the home team still has the edge', async () => {
  for (const lg of Object.keys(LEAGUE)) {
    const t = aim({ lg, mkt: null, proj: 0, blind: true });
    assert.equal(t.margin, LEAGUE[lg].hfa);
    const { sum } = await simulate(lg, t);
    assert.ok(sum.win[1] > sum.win[0], lg);
  }
});

test('home field is not added again when a line already has it', () => {
  assert.equal(aim({ lg: 'nfl', mkt: 3, proj: 3 }).margin, 3);
});

test('the replay is one of the counted games, and every football drive adds up', async () => {
  const { m, b } = await simulate('nfl', { margin: 3, total: 44 });
  for (let seed = 1; seed <= 300; seed++) {
    const rec = [], s = playGame(m, seed, rec);
    assert.deepEqual(s, [b.a[seed - 1], b.h[seed - 1]]);
    for (const d of footballPlays(rec, seed)) {
      const last = d.plays.at(-1);
      assert.ok(d.start >= 1 && d.start <= 99);
      if (d.res === 'TD') assert.equal(last.y1, 100);
      else assert.ok(d.plays.every(p => p.kind === 'fg' || p.y1 < 100));
    }
  }
  const s = playGame(m, typicalSeed(b));
  assert.ok(s[1] > s[0], 'the favorite wins the most likely version');
});

test('schedule splits: records, time of day, stars', () => {
  const game = (date, home, us, them) => ({ date, competitions: [{ status: { type: { completed: true } }, competitors: [
    { id: '12', homeAway: home ? 'home' : 'away', score: { value: us }, leaders: [{ name: 'passingLeader', leaders: [{ athlete: { displayName: 'Pat Mahomes', lastName: 'Mahomes' } }] }] },
    { id: '7', homeAway: home ? 'away' : 'home', score: { value: them } }] }] });
  const s = teamSplits({ events: [game('2026-09-15T00:15Z', true, 31, 10), game('2026-09-27T17:00Z', false, 10, 20), game('2027-01-01T17:00Z', true, 99, 0)] }, 12, '2026-12-18T01:15Z', true, 'nfl');
  assert.deepEqual([s.season.w, s.season.l, s.slot.w, s.slot.l, s.venue.w], [1, 1, 1, 0, 1]);
  assert.equal(s.stars.qb[0].last, 'Mahomes');
  assert.equal(slotOf('2026-12-20T18:00Z', 'nfl').k, 'early');
  assert.equal(slotOf('2026-12-18T01:15Z', 'nfl').k, 'night');
});

test('time of day and form can only nudge', () => {
  const hot = { season: { n: 12, avg: 0 }, slot: { n: 6, avg: 40 }, last5: { n: 5, avg: 40 } }, cold = { season: { n: 12, avg: 0 }, slot: { n: 6, avg: -40 }, last5: { n: 5, avg: -40 } };
  assert.ok(extras('nfl', hot, cold).sum <= LEAGUE.nfl.cap);
  assert.deepEqual(extras('nfl', undefined, undefined), { slot: 0, form: 0, sum: 0 });
});

test('a bet goes green only when the sim and the model agree', () => {
  assert.equal(verdict({ simP: 0.56, need: 0.524, pickSide: 'home', simSide: 'home', tier: 'Play' }).k, 'go');
  assert.equal(verdict({ simP: 0.56, need: 0.524, pickSide: 'home', simSide: 'home', tier: 'Pass' }).k, 'pass');
  assert.equal(verdict({ simP: 0.47, need: 0.524, pickSide: 'home', simSide: 'other', tier: 'Play' }).k, 'split');
  assert.ok(betProb({ n: 2, a: [10, 20], h: [13, 10] }, 'Spread', 'home', -3) === 0, 'a push does not count as a win');
});

test('a green bet must also beat the sharp price', () => {
  const bet = { simP: 0.221, need: 0.17, pickSide: 'home', simSide: 'home', tier: 'Lean' };
  assert.equal(verdict({ ...bet, sharp: { p: 0.16, src: 'Pinnacle' } }).k, 'sharp');
  assert.equal(verdict({ ...bet, sharp: { p: 0.19, src: 'Pinnacle' } }).k, 'go');
  assert.equal(verdict(bet).k, 'go', 'no sharp price: the old rule still applies');
  assert.equal(verdict({ ...bet, tier: 'Pass', sharp: { p: 0.3, src: 'Pinnacle' } }).k, 'pass', 'a good sharp price cannot rescue a pass');
});

test('the sharp price is moved to your number, for the right side', async () => {
  const { b } = await simulate('nfl', { margin: -10.5, total: 50 });
  const fair = { ml: { home: 0.16, away: 0.84, src: 'Pinnacle' }, spread: { point: 11.5, home: 0.54, away: 0.46, src: 'Pinnacle' }, total: { point: 50, over: 0.5, under: 0.5, src: '7-book median' } };
  assert.equal(sharpProb(b, fair, 'ML', 'home').p, 0.16);
  assert.equal(sharpProb(b, fair, 'Spread', 'home', 11.5).p, 0.54);
  assert.equal(sharpProb(b, fair, 'Spread', 'away', -11.5).p, 0.46);
  const h = sharpProb(b, fair, 'Spread', 'home', 10.5).p, a = sharpProb(b, fair, 'Spread', 'away', -10.5).p;
  assert.ok(h < 0.54 && h > 0.45, 'fewer points is worth less');
  assert.ok(a > 0.46 && Math.abs(h + a - 1) < 1e-9);
  assert.equal(sharpProb(b, fair, 'Total', 'over', 50), null, 'a retail median is not a sharp price');
  assert.equal(sharpProb(b, undefined, 'ML', 'home'), null);
});

test('one-tap slip takes green bets, but not a spread and moneyline together', () => {
  const r = (key, type, k, edge) => ({ key, type, k, edge });
  assert.deepEqual(slipPicks([r('s', 'Spread', 'go', 0.03), r('t', 'Total', 'go', 0.02), r('m', 'ML', 'go', 0.05)]), ['m', 't']);
  assert.deepEqual(slipPicks([r('s', 'Spread', 'pass', 0.03), r('m', 'ML', 'sharp', 0.05)]), []);
});
