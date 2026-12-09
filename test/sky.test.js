import { test } from 'node:test';
import assert from 'node:assert/strict';
import { skyKind, skyReply } from '../lib/sky.js';
import handler from '../api/sky.js';

test('weather codes map to sky kinds', () => {
  assert.equal(skyKind(0, 5), 'clear');
  assert.equal(skyKind(2, 40), 'partly');
  assert.equal(skyKind(3, 100), 'cloudy');
  assert.equal(skyKind(0, 90), 'cloudy');
  assert.equal(skyKind(45), 'fog');
  assert.equal(skyKind(61), 'rain');
  assert.equal(skyKind(81), 'rain');
  assert.equal(skyKind(95), 'storm');
  assert.equal(skyKind(73), 'snow');
});

test('reply rounds numbers and reads is_day', () => {
  const r = skyReply({ city: 'Mobile', region: 'AL' }, { temperature_2m: 63.6, weather_code: 2, cloud_cover: 40, is_day: 0, wind_speed_10m: 8.4 });
  assert.deepEqual(r, { city: 'Mobile', region: 'AL', temp: 64, kind: 'partly', label: 'Partly cloudy', isDay: false, cloud: 40, wind: 8 });
});

function mockRes() {
  const r = { code: 0, body: null, headers: {} };
  r.setHeader = (k, v) => { r.headers[k] = v; };
  r.status = (c) => { r.code = c; return r; };
  r.json = (b) => { r.body = b; return r; };
  return r;
}

test('handler uses Vercel IP location and is privately cached', async () => {
  let asked = '';
  globalThis.fetch = async (u) => { asked = u; return { ok: true, json: async () => ({ current: { temperature_2m: 70, weather_code: 61, cloud_cover: 95, is_day: 1, wind_speed_10m: 12 } }) }; };
  const res = mockRes();
  await handler({ headers: { 'x-vercel-ip-latitude': '41.88', 'x-vercel-ip-longitude': '-87.63', 'x-vercel-ip-city': 'Chicago', 'x-vercel-ip-country-region': 'IL' } }, res);
  assert.match(asked, /latitude=41\.88&longitude=-87\.63/);
  assert.equal(res.body.city, 'Chicago');
  assert.equal(res.body.kind, 'rain');
  assert.equal(res.headers['Cache-Control'], 'private, max-age=900');
});

test('handler falls back to Orange Beach and survives a weather outage', async () => {
  globalThis.fetch = async () => { throw new Error('down'); };
  const res = mockRes();
  await handler({ headers: {} }, res);
  assert.equal(res.code, 200);
  assert.equal(res.body.city, 'Orange Beach');
  assert.equal(res.body.kind, 'clear');
});
