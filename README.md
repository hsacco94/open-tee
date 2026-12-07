# Open Tee

Every open tee time near you, on one page instead of thirty.

Open Tee checks every public golf course within a radius you choose and merges their open tee times into one list. Each tee time shows the time, price, course and town, distance, difficulty (from USGA slope), holes and open spots. You can sort and filter the list. Booking happens on the course's own site.

## Run it

```
node dev.js        # http://localhost:3000   (Node 20+, no dependencies)
npm test
```

On Vercel, `api/teetimes.js` runs as a serverless function and everything else is static.

## How it works

```
index.html / app.js / styles.css   front end: search form, merged table, filters, sort
api/teetimes.js                    GET /api/teetimes?zip=02139&radius=20&date=YYYY-MM-DD&players=2&holes=any[&sample=1]
lib/search.js                      picks courses in the radius, fetches them in parallel (9s timeout, 5-min cache), merges
lib/courses.json                   the course registry: location, scorecard, slope/rating, booking platform + ids
lib/adapters/*.js                  one fetcher per booking platform -> [{time, price, spots, holes, ...}]
lib/difficulty.js                  slope -> Easy (<115) / Moderate (<123) / Challenging (<131) / Hard
lib/sample.js                      clearly-labeled sample times for trying the UI in the off-season
```

`research/PLATFORMS.md` has the full fetch recipe for each platform, and `research/courses.json` has the source data and notes behind `lib/courses.json`.

## Coverage (Boston area, 30 courses within ~30 mi of Cambridge)

| Platform | Courses | Status |
|---|---|---|
| TeeItUp (GolfNow) | 11 | Live. Prices use the online promo rate when there is one |
| foreUP | 2 | Live. Re-reads the public booking class when the season changes |
| Teesnap | 1 | Live. Open spots computed from bookings; other golfers' details aren't kept |
| WebTrac (Fresh Pond) | 1 | Live times, but no prices (the city's system doesn't publish them) |
| Chronogolf | 3 | Live when allowed. Cloudflare sometimes blocks server requests; then it's a link |
| Club Prophet, TenFore | 8 | Link only: behind Cloudflare challenges / reCAPTCHA |
| Northstar, Whoosh, phone-only | 4 | Link only: no public API |

Open Tee doesn't get around captchas, bot challenges, or logins. Courses behind them show a "check on its site" link. Keep request volume low; results are cached for 5 minutes.

## Known gaps / next steps

- The booking platforms' terms of service haven't been reviewed. GolfNow-family terms typically prohibit scrapers. Read them, or ask for partner/API access, before taking this public.
- Club Prophet blocks both Boston municipal courses (Franklin Park, George Wright), the two closest to Cambridge. A partnership or the city is the way in.
- Ponkapoag's two courses share one TeeItUp facility and aren't split apart yet.
- Scorecard ratings come from BlueGolf, GolfPass and similar sites, not the USGA database. Each course's sources are in `scorecard_notes`.
- Adding a region means adding courses to `lib/courses.json`. Adding a booking platform means writing one adapter.
