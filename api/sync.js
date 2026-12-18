// Keeps one person's tracked tickets in step across their phone and computer.
// Each person has a long random sync id (made in their browser, shared between their own devices by
// the "Send to my phone" QR code). GET returns what is stored under it; PUT replaces it.
// Storage: Vercel Blob (BLOB_READ_WRITE_TOKEN is added when a Blob store is connected to the project).
import { put, head } from '@vercel/blob';

const ok = id => typeof id === 'string' && /^[A-Za-z0-9_-]{20,64}$/.test(id);

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (!process.env.BLOB_READ_WRITE_TOKEN) return res.status(501).json({ error: 'sync storage not set up' });
  const id = req.query.id;
  if (!ok(id)) return res.status(400).json({ error: 'bad id' });
  const path = `sync/${id}.json`;
  try {
    if (req.method === 'GET') {
      let meta;
      try { meta = await head(path); } catch (e) { return res.status(200).json({ tickets: [], del: {}, at: 0 }); }
      const r = await fetch(meta.url + '?v=' + Date.now(), { cache: 'no-store' });
      return res.status(200).json(await r.json());
    }
    if (req.method === 'PUT' || req.method === 'POST') {
      const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
      if (!body || !Array.isArray(body.tickets)) return res.status(400).json({ error: 'bad body' });
      const text = JSON.stringify({ tickets: body.tickets, del: body.del || {}, at: Date.now() });
      if (text.length > 900_000) return res.status(413).json({ error: 'too big' });
      await put(path, text, { access: 'public', contentType: 'application/json', addRandomSuffix: false, allowOverwrite: true, cacheControlMaxAge: 60 });
      return res.status(200).json({ ok: true });
    }
    return res.status(405).json({ error: 'method' });
  } catch (e) {
    return res.status(500).json({ error: String(e.message || e) });
  }
}
