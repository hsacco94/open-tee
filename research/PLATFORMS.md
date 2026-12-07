# Open Tee: booking-platform fetch recipes

Researched 2026-12-06 with curl and a normal desktop Chrome User-Agent. No logins, no accounts, no captcha or challenge solving. I made only a few requests per course. All endpoints below were called directly, with no cookies.

Registry: `courses.json` (30 courses: 18 verified, 8 platform_blocked, 4 unverified).

| Platform | Courses | Status |
|---|---|---|
| TeeItUp (GolfNow/Kenna) | 11 | Confirmed: JSON, no auth |
| foreUP | 2 | Confirmed: JSON, no auth |
| Chronogolf (Lightspeed) | 3 (2 clubs) | Confirmed: JSON, no auth |
| Teesnap | 1 | Confirmed: JSON, no auth |
| WebTrac (Vermont Systems) | 1 | Confirmed: HTML scrape, no auth |
| Club Prophet CPS Golf | 6 | **platform_blocked** (Cloudflare challenge) |
| TenFore | 2 | **platform_blocked** (reCAPTCHA Enterprise token) |
| Whoosh | 1 | Unverified (session-bound GraphQL) |
| Northstar | 2 | Unverified (stateful JSF portlet) |
| unknown (phone only) | 1 | n/a |

Suggested headers for every call:
`User-Agent: Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36`, `Accept: application/json`.

**CORS:** none of these calls should be made from the browser. Run them server-side in Node. I did not test whether the APIs send permissive CORS headers.

**ToS:** I could not retrieve any platform's terms (PDF links, 404s, JS-rendered pages, 403s). Each course in `courses.json` has a `tos_note` that says this. Read the terms yourself before going live.

---

## 1. TeeItUp (GolfNow "Kenna" booking engine)

Used by: Unicorn, Stoneham Oaks, Presidents, Leo J. Martin, Ponkapoag, Norwood, Braintree, Wayland CC, Maynard, Chelmsford, Olde Scotland Links.

**Find the ids.** The course's booking site is `https://{alias}.book.teeitup.com/` (or `.golf`). The subdomain is the alias. Get the facility id with:

```
GET https://phx-api-be-east-1b.kenna.io/facilities
x-be-alias: unicorn-golf-course
```
This returns `[{id: 13988, courseId: "56d6...", name, address, location: [lng, lat], timeZone, ...}]`. The facility `id` is the same number as the GolfNow facility id, which is a useful cross-check against GolfNow/TeeOff URLs.

**Tee times:**
```
GET https://phx-api-be-east-1b.kenna.io/v2/tee-times?date=YYYY-MM-DD&facilityIds={facility_id}
x-be-alias: {alias}            <- required
```
Trimmed sample (Presidents, 2026-12-08):
```json
[{"dayInfo":{"sunrise":"2026-12-08T12:02:00.000Z","sunset":"..."},
  "teetimes":[{"courseId":"629a019d628c4fe5e22e2c35","teetime":"2026-12-08T12:50:00.000Z","backNine":false,
    "rates":[{"name":"Walking","allowedPlayers":[1,2,3,4],"holes":18,"greenFeeWalking":5300,"dueOnlineWalking":0,
              "transactionFees":0,"acceptCreditCard":false,"tags":[],"golfnow":{"GolfFacilityId":17943}}],
    "bookedPlayers":0,"minPlayers":1,"maxPlayers":4}]}]
```

Field mapping:
- **Tee time:** `teetime`, an ISO timestamp in UTC. Convert it with the facility `timeZone` (America/New_York).
- **Price:** `rates[].greenFeeWalking`, in **cents**, per player. Riding rates should appear as `greenFeeCart` / `dueOnlineRiding`, but every December rate I saw was walking-only, so the cart fields are unconfirmed. `promotion.greenFeeWalking` is the discounted prepaid price. There are several rates per slot (resident, senior, prepaid). For a "public" price, take the lowest rate without the `RO` (resident only) tag; `SRO` marks senior rates.
- **Open spots:** `maxPlayers`, which is also `max(rates[].allowedPlayers)`. Do not compute `4 - bookedPlayers`: at Braintree, `bookedPlayers=3` came with `maxPlayers=1`.
- **Holes:** `rates[].holes` (9 or 18).
- **Courses in a facility:** split by `courseId`. Ponkapoag's two courses share facility 17927.
- **Booking window:** dates outside it return `teetimes: []` plus a `message` such as "Tee times will be available to book from ...". That is still a valid response.
- **What breaks:** a missing or wrong `x-be-alias` returns `{"error":"Booking Engine Settings not found"}`. I saw no auth, tokens or rate limiting at about 1 request/second. The `phx-api-be-east-1b` host name may change, so read it from the booking site's JS if calls start failing.

## 2. foreUP

Used by: Newton Commonwealth (21009/6440) and Brookline/Putterham (19865/2748).

**Find the ids.** The booking URL is `https://foreupsoftware.com/index.php/booking/{course_id}/{schedule_id}`. That HTML page embeds `SCHEDULES = [...]` (teesheet_id, holes, days_in_booking_window) and `"booking_classes":[...]`. Use a class with `"online_booking_protected":"0"`. Protected classes (resident, season ticket, passes) need a login.

**Tee times:**
```
GET https://foreupsoftware.com/index.php/api/booking/times?time=all&date=MM-DD-YYYY&holes=all&players=0
    &booking_class={booking_class}&schedule_id={schedule_id}&schedule_ids[]={schedule_id}&specials_only=0&api_key=no_limits
```
It works with just a browser UA. `X-Requested-With` and `api-key` headers are not required. Trimmed sample (Brookline, 2026-12-07):
```json
[{"time":"2026-12-07 12:00","course_id":19865,"schedule_id":2748,"teesheet_side_name":"Back",
  "available_spots":1,"available_spots_9":1,"available_spots_18":0,"allowed_group_sizes":["1","2","3","4"],
  "holes":9,"green_fee":25,"green_fee_9":25,"green_fee_18":0,"cart_fee":15,"cart_fee_9":15,"cart_fee_18":0,
  "guest_green_fee":25,"pay_online":"required","require_credit_card":true,"booking_class_id":7275,
  "green_fee_tax":0,"cart_fee_tax":0}]
```

Field mapping:
- **Tee time:** `time`, local course time as "YYYY-MM-DD HH:mm".
- **Price:** `green_fee_18` / `green_fee_9`, plus cart fees `cart_fee_18` / `cart_fee_9`. Prices are in dollars, per player, and the cart fee is per rider. `green_fee` and `cart_fee` are the values for the default hole count. Tax goes in `*_tax` fields.
- **Open spots:** `available_spots`, with per-hole-count values in `available_spots_9` / `available_spots_18`.
- **Holes:** `holes`, which is `9`, `18` or `"9/18"`.
- **What breaks:**
  - The response is `[]` outside the booking window (7 days for both courses).
  - Brookline's public class is named "Winter Golf Rates" and will probably change in spring. Re-scrape `booking_classes` periodically.
  - A wrong booking_class returns an empty list or an error string.
  - `api_key=no_limits` is the widget's own public key.

## 3. Chronogolf (Lightspeed Golf)

Used by: Stow Acres (club 19738: South 27974, North 28002) and Sassamon Trace (club 7397, course 8444).

**Find the ids.** The course website embeds `chronogolfSettings = {"clubId": N}` (Wix/Lightspeed widget). Then:
- `GET https://www.chronogolf.com/marketplace/clubs/{club_id}/courses` returns `[{id, name, holes, par, distance, online_booking_enabled}]`.
- `GET https://www.chronogolf.com/marketplace/organizations/{club_id}` returns name, address, `location {lat, lon}` and `slug`.
- `GET https://www.chronogolf.com/marketplace/v2/clubs/{slug}` returns `default_affiliation_type_id` (the public player type) and `features.default_public_booking_range` (in days).

**Tee times:**
```
GET https://www.chronogolf.com/marketplace/clubs/{club_id}/teetimes?date=YYYY-MM-DD&course_id={course_id}&nb_holes=18
    &affiliation_type_ids[]={aff}            <- repeat once per player (4x = foursome)
```
Trimmed sample (Stow South, 2026-12-07):
```json
[{"id":547468188,"course_id":27974,"date":"2026-12-07","start_time":"09:10","hole":1,"format":"normal",
  "out_of_capacity":false,"frozen":false,"restrictions":[],
  "green_fees":[{"affiliation_type_id":146786,"green_fee":50.0,"half_cart":22.58,"price":50.0,"half_cart_price":22.58,"subtotal":50.0}]}]
```

Field mapping:
- **Tee time:** `date` + `start_time`, in local time.
- **Price:** `green_fees[].green_fee`, per player in dollars. `half_cart` is the per-player cart share. There is one `green_fees` entry per requested player.
- **Open spots:** not exposed as a number. `out_of_capacity: true` means the requested group size does not fit. Query with 1 player and treat that as "available", or probe 4/3/2/1 if you need a count. In one test, 37 of 41 slots fit a foursome.
- **Holes:** the `nb_holes` request parameter (9 or 18). Check `courses[].holes`; Stow North is 9 holes.
- **What breaks:**
  - Omitting `affiliation_type_ids[]` returns 422 "Player type provided is not valid".
  - A date beyond the public range returns 422 "You are out of your booking range ... 10 days in advance". Treat that as empty.
  - Closed days return `[]`.
  - The v2 endpoint `GET /marketplace/v2/teetimes?start_date=..&course_ids=..&holes=18&page=1` returned `{"status":"closed","teetimes":[]}` even on a day v1 had times, so use v1.
  - I saw no auth or rate limits.

## 4. Teesnap

Used by: Sandy Burr CC (subdomain `sandyburr`, course 471).

**Find the ids.** The booking site is `https://{sub}.teesnap.net/`. Its API host swaps `.teesnap.net` for `.api.teesnap.net` (from the Angular bundle config).
- `GET https://{sub}.api.teesnap.net/api/bookingsite/property` returns `data.courses[]` with `id`, `holes_array`, `players_array`, `start_date`/`end_date` (the booking window), `min_players`, `latitude`/`longitude`.

**Tee times:**
```
GET https://{sub}.api.teesnap.net/api/bookingsite/teetimes-day?course={course_id}&date=YYYY-MM-DD&players=2&holes=18&addons=off
```
Trimmed sample (2026-12-07):
```json
{"teeTimes":{
  "teeTimes":[{"teeTime":"2026-12-07T09:30:00","rackRateName":"Off Season Weekday before 1:00",
     "prices":[{"roundType":"NINE_HOLE","price":"30.00","priceWithAddOn":"45.00"},{"roundType":"EIGHTEEN_HOLE","price":"55.00","priceWithAddOn":"80.00"}],
     "teeOffSections":[{"teeOff":"FRONT_NINE","bookings":[56023770],"isHeld":false}],"shotgun":false}],
  "bookings":[{"bookingId":56023770,"golfers":[167530811,167530812],"roundType":"EIGHTEEN_HOLE"}],
  "golfers":[...], "teeSheetPriceOverrides":[...]}}
```

Field mapping:
- **Tee time:** `teeTime`, local time with no offset.
- **Price:** `prices[]` by `roundType`. `price` is the per-player green fee. `priceWithAddOn` is the price with cart.
- **Open spots:** not given directly. Compute 4 minus the golfers in the slot's bookings: `teeOffSections[].bookings` → `bookings[bookingId].golfers.length`. Skip slots with `isHeld: true`.
- **Holes:** `prices[].roundType` (NINE_HOLE / EIGHTEEN_HOLE).
- **What breaks:**
  - The response includes other customers' booking metadata (golfer ids, group names). Don't store or display it.
  - The bundle contains a reCAPTCHA site key, apparently for login/checkout. Search did not need it.
  - Online booking requires at least 2 players.

## 5. WebTrac (Vermont Systems): Fresh Pond, Cambridge

The search is a plain GET form that returns HTML. It needs no CSRF token or session.
```
GET https://secure.cambridgema.gov/webtrac/web/search.html?Action=Start&SubAction=&module=GR&display=Detail
    &secondarycode=1&numberofplayers=1&begindate=MM%2FDD%2FYYYY&begintime=05%3A00AM&numberofholes=9
```
`secondarycode`: 1 = Fresh Pond Golf Course, 2 = indoor simulator.

Parse `table#grwebsearch_output_table tbody tr`. Each row has these cells (by `data-title`):
- `Time` (" 7:00 am")
- `Date`
- `Holes` ("9 (Front)")
- `Course`
- `Status` ("Available")
- the add-to-cart link, which carries `GRFMIDList` (slot id) and `GlobalSalesArea_GRNumSlots`.

When nothing matches, the page says "Your search did not return any matching results." Sample from the simulator, 2026-12-07: six rows from 7:00 to 12:00, all "Available".

What breaks:
- Results have **no price**. Take rates from freshpondgolf.com/course-info/rates.
- Results have **no open-spot count**. Search with `numberofplayers=N` to test whether N fit.
- The date picker limits the window to roughly today+3 days.
- The course is closed in winter.

## 6. Blocked or unverified platforms

- **Club Prophet CPS Golf** (`{site}.cps.golf`; Boston's Devine and George Wright, Shaker Hills, Juniper Hill, Gannon, Beverly): **platform_blocked**.
  - The SPA config at `/onlineresweb/Home/Configuration` is public. It shows `onlineApi = https://{site}.cps.golf/onlineres/onlineapi/api/v1/onlinereservation` and an identity server for bearer tokens.
  - The TeeTimes API itself answers with `HTTP 403`, `cf-mitigated: challenge` (Cloudflare managed challenge) on every site I tested. On georgewright the whole web app does this.
  - Getting data would mean passing the challenge, so I stopped there.
- **TenFore** (`fox.tenfore.golf/{vanity}`, API `https://swan.tenfore.golf/api`; Sagamore Spring and Mount Hood): **platform_blocked**.
  - `GolfCourse/GetGolfCourseByVanity?vanityName=` is public and gives `golfCourseID`, lat/lng and phone.
  - `TeeTimes/Search?golfCourseIds=..&dateFrom=..&dateTo=..&players=..&holes=..` requires `X-Recaptcha-Token` (reCAPTCHA Enterprise). Without it the response is 400 "Request could not be verified".
- **Whoosh** (Brookmeadow): **unverified**.
  - `POST https://api.app.whoosh.io/private/api` is an open GraphQL endpoint. `unauthenticatedClub(slug:"brookmeadow-country-club"){id supportsPublic}` works.
  - Tee-sheet queries (`TimeSlotListInternalQuery`) need `memberId` and `membershipTypeId` from a session, and the app does a Queue-it preflight.
  - This needs more work, possibly a guest-session mutation. Check whether that counts as "creating an account" before pursuing it.
- **Northstar** (Granite Links, Marlborough CC): **unverified**. The guest tee-time page is a Liferay/PrimeFaces JSF portlet with `javax.faces.ViewState`; I found no JSON API. Skip, or link out.
- **GolfNow.com itself:** not needed. Every GolfNow-listed course I checked also had a TeeItUp booking engine with the same facility id.

## 7. Other surprises and gotchas

- **mass.gov returns 403 to scripts.** The DCR golf courses are on `statemadcrgolf.com`, which links the TeeItUp aliases.
- **pinemeadowsgolf.com is Pine Meadows in Lebanon, PA** (Chronogolf 12466), not Lexington, MA. Lexington's Pine Meadows takes phone bookings only.
- **Colonial Golf Club (Wakefield/Lynnfield) closed around 2007.** The Lynnfield town course on that site is now King Rail Reserve, and I found no online booking for it, so it is excluded.
- **TeeItUp aliases exist even when a course's site links another platform.** Brookline has a `brookline-golf-course` alias, but its site uses foreUP. Use the platform the course itself links.
- **Leo J. Martin** is reportedly closed for renovation through 2026.
- **Stow Acres North** is now 9 holes.
- **Timezones:** TeeItUp returns UTC. foreUP, Chronogolf, Teesnap and WebTrac return local course time.
- **Units:** TeeItUp prices are in cents. foreUP, Chronogolf and Teesnap prices are in dollars, as numbers or strings.
