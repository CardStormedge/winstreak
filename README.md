# WinStreak

Smarter bets. Every game.

## Files
- `index.html` — the whole app
- `partners.html` — the partner pitch page at winstreak.now/partners (add `?for=prophetx` or `?for=novig` to personalize it)
- `pro.html` — the WinStreak Pro pricing page at winstreak.now/pro (prices are set at the top of its script)
- `api/pro.js` — sends "Get Pro" to your checkout page
- `vercel.json` — serves pages without the .html ending
- `api/espn.js` — backup proxy for live ESPN data
- `api/scan.js` — bet-slip scanner (reads a photo of any slip so the Live tracker can follow it)
- `fees.js` — what Novig and ProphetX charge, in one place. When either one changes its fees, edit this file only
- `api/odds.js` — sharp odds feed (fair no-vig price, juice and best price at each book)
- `api/sky.js` — the visitor's local weather (Vercel IP city + Open-Meteo, no key) so the day sky matches outside
- `lib/fair.js` — the fair-odds math (`npm test` checks it)
- `sim.js` — the game simulator screen (court, field and rink animation, bet guide)
- `lib/sim.js` — the simulator math: 10,000 games per matchup, aimed at the model's projection (`npm test` checks it)
- `lib/moves.js` — explains line movement (open vs now) from injuries, weather, results and Pinnacle
- `package.json` — tells Vercel the API files are modern JavaScript

## Game simulator (VS button)
Tap **VS Simulate** on any NFL, college football, NBA, college basketball or NHL game that hasn't started.
It plays the game 10,000 times, shows the most likely version on the court or field in about a minute
(less at 2× or 4×), then compares the win rates with the betting price.
- It starts from the same projection as the picks: line, power rating, injuries, rest and weather.
- Home field is always counted: once, because the betting line already includes it. With no line, it's added.
- **Why the line moved** shows open vs now and the facts that fit. ESPN refreshes the line about every 3 minutes.
  Pinnacle updates as often as `ODDS_CACHE_SECONDS` allows. Under 3 hours old, it's the starting point for the projection.
- Day/night and last-five form come from ESPN's season results and can only nudge the number (1 to 1.5 points at most).
- **Make my bet slip** puts the green bets on your slip. From there you can track the ticket, save it as a picture,
  or tap Bet on Novig / ProphetX, which copies the legs and opens the app (neither app lets a website fill in the bet).
- A bet turns green only when the simulation and the model's own pick agree, and it also beats the sharp
  book's (Pinnacle's) fair price when the odds feed has one.

## Put it online (Vercel)
1. Create a GitHub repo and upload everything, keeping the `api` folder.
2. In Vercel: Add New → Project → import the repo → Deploy.
3. Buy your domain, then Vercel → Project → Settings → Domains → add it.

## Save a parlay as one picture
On the slip, tap **One picture** (or **Save as one picture** on the ticket). Every leg, even 40+,
is packed onto one image with the odds, stake and payout. Small tickets get a QR code that loads
the whole ticket into WinStreak on any phone. Bigger tickets can be loaded with 📸 Scan slip.

## Turn on slip scanning (📸 Scan slip)
1. Go to console.anthropic.com, sign in, add a few dollars of credit, then API Keys → Create Key. Copy it.
2. Vercel → Project → Settings → Environment Variables, add `ANTHROPIC_API_KEY` = that key.
   If `WINSTREAK_PIN` is set, the scanner asks for it once per phone, so strangers can't use your key.
3. Redeploy. Tap 📸 Scan slip, take or pick a photo of any bet slip (any sportsbook),
   check the legs, and tap Track it. Each scan costs about a penny.

Legs on games WinStreak follows update live. Anything else (another sport, a market WinStreak
doesn't list) still goes in the ticket, and you tap Won, Lost or Push when it settles.

## Turn on the sharp odds feed (fair prices)
1. Sign up at the-odds-api.com and copy your API key. The free plan is fine for testing.
2. Vercel → Project → Settings → Environment Variables, add `ODDS_API_KEY` = that key.
   Optional: `ODDS_CACHE_SECONDS` (default 600) sets how long one pull is reused, and
   `ODDS_LEAGUES` (for example `nfl,nba`) limits which leagues use credits.
   On the free 500-credit plan, use `ODDS_LEAGUES=nfl,nba` and `ODDS_CACHE_SECONDS=43200`.
3. Redeploy. Each game card gets a **No-vig fair** row (the true odds with the juice removed,
   from Pinnacle when it has the game, otherwise the median of all books) and a line under it
   with the juice you're paying and the best moneyline price at each book, with its EV.

Cost: each fresh pull is 3 credits per league (moneyline, spread, total from 9 books).
With the 10-minute cache that's at most about 18 credits an hour per league while people are
on the site. Raise `ODDS_CACHE_SECONDS` if the free credits run out too fast.
Without the key, the site works exactly as before.

## Turn on Pro checkout
1. In Stripe: Product catalog → add "WinStreak Pro" with a $14.99 monthly price and a $119 yearly price
   (or whatever pro.html shows), then create a Payment Link for each.
2. Vercel → Environment Variables: `PRO_MONTHLY_URL` and `PRO_YEARLY_URL` = those two links. Redeploy.
Until then, "Get Pro" shows a note that every Pro feature is free during launch, with a way to email you.

## Player props

`api/props.js` gathers one NFL or NBA game's prop lines, rosters and game logs from ESPN. It uses no Odds API credits. `lib/props.js` does the math.

- The Over chance starts from the two-sided price with the juice removed, then moves at most 6 points toward how often the player clears the line in his own games.
- NBA lines come with prices. NFL lines don't, so a price is only judged after the user types the one in their app.
- Props stay out of the automatic tickets and the launch log until they have a graded record.


## Visitors

`visits.js` loads Vercel Web Analytics on every page. Open `/?me=1` once on your own device to leave it out of the count.
