// Daily launch-ticket logger for WinStreak (saves today, grades earlier days).
// Saves WinStreak's daily launch tickets (Liftoff → Moonshot) and grades past days at $10 each.
// Runs in GitHub Actions (see .github/workflows/launch-log.yml): opens winstreak.now in a headless
// browser on Central time, lets the page build and grade the tickets, and writes the result to
// data/launch-log.json and data/launch-log.csv so the history lives in the repo.
import { chromium } from 'playwright';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const SITE = process.env.SITE || 'https://www.winstreak.now/';
const FILE = 'data/launch-log.json';
const prev = existsSync(FILE) ? JSON.parse(readFileSync(FILE, 'utf8')) : {};

const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const ctx = await browser.newContext({ timezoneId: 'America/Chicago', viewport: { width: 1280, height: 900 } });
// Seed the page's storage with the saved history and the Tonight view before it loads.
await ctx.addInitScript(log => {
  try {
    localStorage.setItem('eb-launch', JSON.stringify(log));
    localStorage.setItem('eb-scope', JSON.stringify('tonight'));
  } catch (e) {}
}, prev);
const page = await ctx.newPage();
page.on('pageerror', e => console.error('page error:', e.message));
await page.goto(SITE, { waitUntil: 'domcontentloaded', timeout: 60000 });

// Wait for live data, then give grading (which fetches old scoreboards and box scores) time to finish.
const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago' }).format(new Date());
let log = prev;
for (let i = 0; i < 40; i++) {
  await page.waitForTimeout(3000);
  log = await page.evaluate(() => JSON.parse(localStorage.getItem('eb-launch') || '{}'));
  const live = await page.evaluate(() => /live/i.test(document.getElementById('mode')?.textContent || ''));
  if (live && i >= 10) break;
}
await browser.close();

// The early-morning run only grades: today's tickets are saved by the later run, closer to game time.
if (process.env.GRADE_ONLY && !prev[today]) delete log[today];
if (!log[today]) console.log(`No tickets saved for ${today} (no open games today, or the live feed failed).`);

// One CSV row per ticket, $10 each.
const dec = o => (o > 0 ? 1 + o / 100 : 1 + 100 / -o);
const rows = [['Date', 'Saved', 'Ticket', 'Legs', 'Legs won', 'Legs lost', 'Pending', 'Result', '$10 pays if all hit', 'Profit at $10', 'Leg(s) that missed', 'All legs']];
for (const day of Object.keys(log).sort()) {
  for (const t of log[day].tickets) {
    const L = t.legs, won = L.filter(b => b.res === 'won').length, lost = L.filter(b => b.res === 'lost').length;
    const push = L.filter(b => b.res === 'push').length, pend = L.length - won - lost - push;
    const D = L.reduce((m, b) => m * dec(b.odds ?? -110), 1), Dw = L.reduce((m, b) => m * (b.res === 'push' ? 1 : dec(b.odds ?? -110)), 1);
    const st = lost ? 'Lost' : pend ? 'Pending' : 'Won';
    const profit = st === 'Won' ? 10 * Dw - 10 : st === 'Lost' ? -10 : '';
    rows.push([day, log[day].at, t.n, L.length, won, lost, pend, st, (10 * D).toFixed(2), profit === '' ? '' : profit.toFixed(2),
      L.filter(b => b.res === 'lost').map(b => b.label).join('; '),
      L.map(b => `${b.res === 'won' ? 'W' : b.res === 'lost' ? 'L' : b.res === 'push' ? 'P' : '?'} ${b.label} (${b.game || ''})`).join('; ')]);
  }
}
const csv = rows.map(r => r.map(c => /[",\n]/.test(String(c)) ? `"${String(c).replace(/"/g, '""')}"` : c).join(',')).join('\n') + '\n';
writeFileSync(FILE, JSON.stringify(log, null, 1) + '\n');
writeFileSync('data/launch-log.csv', csv);
console.log(`Saved ${Object.keys(log).length} day(s).`);
