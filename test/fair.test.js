import test from 'node:test';
import assert from 'node:assert/strict';
import { dec, imp, toAmerican, ev, noVig, summarize } from '../lib/fair.js';

const near = (a, b, tol = 0.001) => assert.ok(Math.abs(a - b) < tol, `${a} ≉ ${b}`);

test('odds conversions', () => {
  near(dec(-110), 1.9091);
  near(dec(150), 2.5);
  near(imp(-110), 0.5238);
  assert.equal(toAmerican(0.5798), -138);
  assert.equal(toAmerican(0.4202), 138);
});

test('no-vig on -150 / +130 matches the spec example', () => {
  const nv = noVig(-150, 130);
  near(nv.a, 0.580);
  near(nv.b, 0.420);
  near(nv.hold, 0.0336);
});

test('-110 both sides is a 4.5% hold and 50/50 fair', () => {
  const nv = noVig(-110, -110);
  near(nv.a, 0.5);
  near(nv.hold, 0.0455);
});

test('EV: fair 42% at +150 is about +5%', () => {
  near(ev(0.42, 150), 0.05);
});

const event = {
  id: 'e1',
  commence_time: '2026-12-14T18:00:00Z',
  home_team: 'Chicago Bears',
  away_team: 'Jacksonville Jaguars',
  bookmakers: [
    { key: 'pinnacle', title: 'Pinnacle', markets: [
      { key: 'h2h', outcomes: [{ name: 'Chicago Bears', price: -150 }, { name: 'Jacksonville Jaguars', price: 130 }] },
      { key: 'spreads', outcomes: [{ name: 'Chicago Bears', price: -105, point: -3 }, { name: 'Jacksonville Jaguars', price: -105, point: 3 }] },
      { key: 'totals', outcomes: [{ name: 'Over', price: -102, point: 47.5 }, { name: 'Under', price: -108, point: 47.5 }] },
    ] },
    { key: 'draftkings', title: 'DraftKings', markets: [
      { key: 'h2h', outcomes: [{ name: 'Chicago Bears', price: -160 }, { name: 'Jacksonville Jaguars', price: 135 }] },
      { key: 'spreads', outcomes: [{ name: 'Chicago Bears', price: -110, point: -3 }, { name: 'Jacksonville Jaguars', price: -110, point: 3 }] },
    ] },
    { key: 'fanduel', title: 'FanDuel', markets: [
      { key: 'h2h', outcomes: [{ name: 'Chicago Bears', price: -155 }, { name: 'Jacksonville Jaguars', price: 150 }] },
      { key: 'spreads', outcomes: [{ name: 'Chicago Bears', price: -115, point: -2.5 }, { name: 'Jacksonville Jaguars', price: -105, point: 2.5 }] },
    ] },
  ],
};

test('summarize uses Pinnacle as fair and finds the best retail price', () => {
  const s = summarize(event);
  assert.equal(s.fair.ml.src, 'Pinnacle');
  near(s.fair.ml.home, 0.580);
  assert.deepEqual({ price: s.best.ml.away.price, book: s.best.ml.away.book }, { price: 150, book: 'FanDuel' });
  near(s.best.ml.away.ev, 0.05, 0.002);            // 42% at +150 ≈ +5% EV
  assert.equal(s.best.spread.home.book, 'DraftKings'); // only books at -3 compare; FanDuel is at -2.5
  assert.equal(s.fair.total.point, 47.5);
  assert.deepEqual(s.best.total, {}); // no retail book posted a total: no best price
  assert.equal(s.juice.total, null);
});

test('without a sharp book, fair is the median at the most common point', () => {
  const noSharp = { ...event, bookmakers: event.bookmakers.filter(b => b.key !== 'pinnacle') };
  const s = summarize(noSharp);
  assert.equal(s.fair.ml.src, '2-book median');
  near(s.fair.ml.home + s.fair.ml.away, 1);
  assert.equal(s.fair.total, undefined);
});
