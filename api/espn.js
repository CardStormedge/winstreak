// Vercel serverless proxy: only used if a browser blocks direct calls to ESPN.
export default async function handler(req, res) {
  const u = String(req.query.u || '');
  if (!/^https:\/\/site\.api\.espn\.com\/apis\/site\/v2\/sports\//.test(u)) return res.status(400).json({ error: 'bad url' });
  const r = await fetch(u);
  res.setHeader('Cache-Control', 's-maxage=60, stale-while-revalidate=120');
  res.status(r.status).json(await r.json());
}
