// WinStreak bet-slip scanner (Vercel serverless function, Node 18+).
// Send a photo or screenshot of a bet slip (Kalshi, DraftKings, FanDuel, any book)
// and get back the legs, odds, stake and payout as clean data the Live tracker can follow.
//
// Required env var (Vercel → Project → Settings → Environment Variables):
//   ANTHROPIC_API_KEY   from console.anthropic.com → API Keys
// Optional:
//   WINSTREAK_PIN       if set, every scan must include this PIN (stops strangers using your key)
//   ANTHROPIC_MODEL     defaults to claude-sonnet-5-5

const MODEL = process.env.ANTHROPIC_MODEL || 'claude-sonnet-5-5';

const TOOL = {
  name: 'record_bet_slip',
  description: 'Record every bet on the slip exactly as printed.',
  input_schema: {
    type: 'object',
    properties: {
      book: { type: 'string', description: 'Sportsbook or exchange name, e.g. Kalshi, DraftKings, FanDuel' },
      stake: { type: ['number', 'null'], description: 'Total dollars wagered / cost' },
      payout: { type: ['number', 'null'], description: 'Total dollars returned if it wins (to pay / potential payout), including stake' },
      parlay: { type: 'boolean', description: 'true if the legs are one parlay/combo ticket, false if separate straight bets' },
      legs: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            league: { type: 'string', enum: ['nfl', 'nba', 'ncaaf', 'ncaab', 'nhl', 'mlb', 'other'] },
            away: { type: 'string', description: 'Away team standard ESPN abbreviation, e.g. KC, LAR, WSH, GS. Empty if unknown.' },
            home: { type: 'string', description: 'Home team standard ESPN abbreviation. Empty if unknown.' },
            type: { type: 'string', enum: ['ML', 'Spread', 'Total', 'Prop', 'Other'] },
            team: { type: 'string', description: 'For ML or Spread: abbreviation of the team picked. For a Kalshi "Will X win" Yes contract, X; for No, the other team.' },
            side: { type: 'string', description: 'For Total or Prop: Over or Under' },
            line: { type: ['number', 'null'], description: 'Spread (e.g. -2.5), total (43.5) or prop line. For "25+ points" style props use 24.5 with side Over.' },
            odds: { type: ['number', 'null'], description: 'American odds for this leg if shown, e.g. -110 or 240' },
            price_cents: { type: ['number', 'null'], description: 'Kalshi or prediction-market price per contract in cents (1-99), if shown' },
            player: { type: 'string', description: 'Player name for props' },
            stat: { type: 'string', enum: ['passYds', 'rushYds', 'recYds', 'rushAtt', 'rec', 'anyTD', 'pts', 'reb', 'ast', 'other', ''], description: 'Prop stat' },
            date: { type: 'string', description: 'Game date as YYYY-MM-DD if shown or inferable' },
            text: { type: 'string', description: 'The leg exactly as written on the slip' },
          },
          required: ['league', 'type', 'text'],
        },
      },
      notes: { type: 'string', description: 'Anything unclear or unreadable' },
    },
    required: ['legs'],
  },
};

const toAmerican = c => {
  const p = Math.min(.99, Math.max(.01, c / 100));
  return p >= .5 ? -Math.round(p / (1 - p) * 100) : Math.round((1 - p) / p * 100);
};

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'GET') {
    return res.status(200).json({ ready: !!process.env.ANTHROPIC_API_KEY, pin: !!process.env.WINSTREAK_PIN });
  }
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  if (!process.env.ANTHROPIC_API_KEY) return res.status(503).json({ error: 'Scanning is not set up yet. Add ANTHROPIC_API_KEY in Vercel, then redeploy.' });

  const { image, pin, today } = req.body || {};
  if (process.env.WINSTREAK_PIN && pin !== process.env.WINSTREAK_PIN) return res.status(401).json({ error: 'Wrong PIN.' });
  const m = /^data:(image\/(?:jpeg|png|webp|gif));base64,(.+)$/.exec(String(image || ''));
  if (!m) return res.status(400).json({ error: 'That file is not a photo.' });
  if (m[2].length > 4_000_000) return res.status(413).json({ error: 'Photo is too big. Try a screenshot instead.' });

  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-api-key': process.env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01' },
    body: JSON.stringify({
      model: MODEL,
      max_tokens: 8000,
      tools: [TOOL],
      tool_choice: { type: 'tool', name: TOOL.name },
      messages: [{
        role: 'user',
        content: [
          { type: 'image', source: { type: 'base64', media_type: m[1], data: m[2] } },
          { type: 'text', text: `This is a photo or screenshot of a sports bet slip. Today is ${String(today || new Date().toISOString().slice(0, 10)).slice(0, 10)}. Read every leg and record it. Use standard ESPN team abbreviations. Only record what is actually on the slip; leave a field empty or null if you can't read it. If this isn't a bet slip, return an empty legs list and say why in notes.` },
        ],
      }],
    }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) return res.status(502).json({ error: j?.error?.message || `Scanner error ${r.status}` });
  const out = j.content?.find(c => c.type === 'tool_use')?.input;
  if (!out) return res.status(502).json({ error: "Couldn't read that slip. Try a clearer screenshot." });
  (out.legs || []).forEach(l => { if (l.odds == null && l.price_cents) l.odds = toAmerican(l.price_cents) });
  return res.status(200).json(out);
}
