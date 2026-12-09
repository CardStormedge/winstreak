// WinStreak Pro checkout (Vercel serverless function).
// Sends the "Get Pro" button to your payment page. Until one is set up,
// it sends people back to /pro with a note to join the founding list.
//
// Env vars (Vercel → Project → Settings → Environment Variables):
//   PRO_MONTHLY_URL   a Stripe Payment Link (or any checkout URL) for the monthly plan
//   PRO_YEARLY_URL    the same for the yearly plan
export default function handler(req, res) {
  const plan = req.query.plan === 'monthly' ? 'monthly' : 'yearly';
  const url = plan === 'monthly' ? process.env.PRO_MONTHLY_URL : process.env.PRO_YEARLY_URL;
  const ok = typeof url === 'string' && /^https:\/\//.test(url);
  res.setHeader('Cache-Control', 'no-store');
  res.redirect(302, ok ? url : '/pro?waitlist=1#plans');
}
