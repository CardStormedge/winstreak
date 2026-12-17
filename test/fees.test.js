import test from 'node:test';
import assert from 'node:assert/strict';
import '../fees.js';
const { RATES, cost, worst, net } = globalThis.FEES;
const near = (a, b, e = 1e-4) => assert.ok(Math.abs(a - b) < e, `${a} vs ${b}`);

test("Novig's own example: 10,000 one-cent-scale contracts at 0.50 costs $0.75 per 100 $1 contracts", () => near(100 * RATES.novig.straight(0.5), 0.75));
test("Novig parlay example: a 10 cent price becomes a 10.9 cent quote", () => near(cost('novig', 0.10, true), 0.109));
test("ProphetX's straight examples: 100 contracts at $0.62 = $0.59, at $0.40 = $0.60", () => {
  assert.equal((100 * RATES.px.straight(0.62)).toFixed(2), '0.59');
  assert.equal((100 * RATES.px.straight(0.40)).toFixed(2), '0.60');
});
test("ProphetX's parlay example: 100 contracts at $0.65 = $1.01", () => assert.equal((100 * RATES.px.parlay(0.65)).toFixed(2), '1.01'));
test('worst is never cheaper than either exchange, and a fee never raises the payout', () => {
  for (const par of [false, true]) for (let P = 0.001; P < 0.999; P += 0.007) {
    for (const k of ['novig', 'px']) assert.ok(worst(P, par) >= cost(k, P, par));
    assert.ok(worst(P, par) > P); assert.ok(net(1 / P, par) < 1 / P);
  }
});
test('-110 needs 53.1% after the fee, not 52.4%', () => near(worst(110 / 210), 0.5313));
