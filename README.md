# WinStreak

Smarter bets. Every game.

## Files
- `index.html` — the whole app
- `api/espn.js` — backup proxy for live ESPN data
- `api/kalshi.js` — Kalshi bridge (finds the game market, places your orders)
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
