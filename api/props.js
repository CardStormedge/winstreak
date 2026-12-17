// WinStreak player props feed (Vercel serverless function). Free: it uses no Odds API credits.
// Lines, opening lines and (for basketball) prices come from ESPN's listed sportsbook, history from ESPN game logs.
//
// GET /api/props?lg=nfl&eid=401873124&h=24&a=25   (h and a are ESPN team ids)
import { pairProps, logValues, history } from '../lib/props.js';

const PATH = { nfl: ['football', 'nfl'], nba: ['basketball', 'nba'] };
const MAX_PLAYERS = 40;

async function get(u) {
  const c = new AbortController(), t = setTimeout(() => c.abort(), 6000);
  try { const r = await fetch(u, { signal: c.signal }); if (!r.ok) throw new Error(String(r.status)); return await r.json(); }
  finally { clearTimeout(t); }
}

export default async function handler(req, res) {
  const { lg, eid, h, a } = req.query, p = PATH[lg];
  if (!p || ![eid, h, a].every(x => /^\d{1,12}$/.test(String(x || '')))) return res.status(400).json({ error: 'Use lg=nfl or nba with eid, h and a.' });
  const site = `https://site.api.espn.com/apis/site/v2/sports/${p[0]}/${p[1]}`;
  try {
    const [props, ...rosters] = await Promise.all([
      get(`https://sports.core.api.espn.com/v2/sports/${p[0]}/leagues/${p[1]}/events/${eid}/competitions/${eid}/odds/100/propBets?limit=1000`),
      ...[h, a].map(t => get(`${site}/teams/${t}/roster`)),
    ]);
    const who = {};
    rosters.forEach((r, i) => (r.athletes || []).flatMap(x => x.items || [x]).forEach(x => {
      who[x.id] = { player: x.displayName || x.fullName, jersey: String(x.jersey || ''), pos: x.position?.abbreviation || '', tm: i ? 'a' : 'h', inj: x.injuries?.[0]?.status || '' };
    }));
    const list = pairProps(props.items, lg).filter(x => who[x.pid]);
    const ids = [...new Set(list.map(x => x.pid))].slice(0, MAX_PLAYERS), logs = {};
    await Promise.all(ids.map(async id => {
      try { logs[id] = await get(`https://site.web.api.espn.com/apis/common/v3/sports/${p[0]}/${p[1]}/athletes/${id}/gamelog`); } catch (e) { /* no log: the line still shows */ }
    }));
    const out = list.map(x => {
      const vals = logs[x.pid] ? logValues(logs[x.pid], x.stat, eid) : [], s = history(vals, x.stat, x.line);
      return { ...x, ...who[x.pid], ...s, vals: vals.slice(0, 10).map(v => ({ v: v.v, o: v.o })) };
    }).filter(x => x.stat !== 'anyTD' || x.n >= 4);
    res.setHeader('Cache-Control', `s-maxage=${out.length ? 600 : 300}, stale-while-revalidate=1200`);
    res.status(200).json({ lg, eid, at: new Date().toISOString(), props: out });
  } catch (e) {
    if (e.message === '404') { res.setHeader('Cache-Control', 's-maxage=300'); return res.status(200).json({ lg, eid, at: new Date().toISOString(), props: [] }); }
    res.status(502).json({ error: 'Could not reach the player prop feed.' });
  }
}
