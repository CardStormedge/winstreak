# WinStreak

Smarter bets. Every game.

## Files
- `index.html` — the whole app
- `api/espn.js` — backup proxy for live ESPN data
- `api/kalshi.js` — Kalshi bridge (finds the game market, places your orders)
- `api/scan.js` — bet-slip scanner (reads a photo of any slip so the Live tracker can follow it)
- `api/odds.js` — sharp odds feed (fair no-vig price, juice and best price at each book)
- `lib/fair.js` — the fair-odds math (`npm test` checks it)
- `package.json` — tells Vercel the API files are modern JavaScript

## Put it online (Vercel)
1. Create a GitHub repo and upload all four items, keeping the `api` folder.
2. In Vercel: Add New → Project → import the repo → Deploy.
3. Buy your domain, then Vercel → Project → Settings → Domains → add it.

## Turn on Kalshi trading (your account only)
1. Start with the Kalshi DEMO site (demo.kalshi.co) to paper trade with fake money.
   Log in → Account & security → API Keys → create a key. Save the Key ID and the private key file.
2. Vercel → Project → Settings → Environment Variables, add:
   - `KALSHI_KEY_ID` = your key ID
   - `KALSHI_PRIVATE_KEY` = the full private key text (BEGIN/END lines included)
   - `WINSTREAK_PIN` = a PIN only you know
   - `KALSHI_ENV` = `demo` (switch to `prod` only when you're ready for real money, with a key from kalshi.com)
   - Optional: `KALSHI_MAX_ORDER_USD` (default 25), `KALSHI_DAILY_MAX_USD` (default 100)
3. Redeploy. On any moneyline pick, tap "Buy on Kalshi", check the price vs. the model, enter your PIN, and buy.

Safety: the key never reaches the browser, every order needs your PIN, orders are fill-or-kill at your
max price, and per-order and daily dollar limits are enforced on the server.

## Turn on slip scanning (📸 Scan slip)
1. Go to console.anthropic.com, sign in, add a few dollars of credit, then API Keys → Create Key. Copy it.
2. Vercel → Project → Settings → Environment Variables, add `ANTHROPIC_API_KEY` = that key.
   If `WINSTREAK_PIN` is set, the scanner asks for it once per phone, so strangers can't use your key.
3. Redeploy. Tap 📸 Scan slip, take or pick a photo of any bet slip (Kalshi, DraftKings, FanDuel…),
   check the legs, and tap Track it. Each scan costs about a penny.

Legs on games WinStreak follows update live. Anything else (another sport, a market WinStreak
doesn't list) still goes in the ticket, and you tap Won, Lost or Push when it settles.

## Turn on the sharp odds feed (fair prices)
1. Sign up at the-odds-api.com and copy your API key. The free plan is fine for testing.
2. Vercel → Project → Settings → Environment Variables, add `ODDS_API_KEY` = that key.
   Optional: `ODDS_CACHE_SECONDS` (default 600) sets how long one pull is reused.
3. Redeploy. Each game card gets a **No-vig fair** row (the true odds with the juice removed,
   from Pinnacle when it has the game, otherwise the median of all books) and a line under it
   with the juice you're paying and the best moneyline price at each book, with its EV.

Cost: each fresh pull is 3 credits per league (moneyline, spread, total from 10 books).
With the 10-minute cache that's at most about 18 credits an hour per league while people are
on the site. Raise `ODDS_CACHE_SECONDS` if the free credits run out too fast.
Without the key, the site works exactly as before.
