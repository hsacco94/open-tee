// TeeItUp (GolfNow's "Kenna" booking engine). JSON, prices in cents, times in UTC.

import { get, localHHMM } from './http.js';

const API = 'https://phx-api-be-east-1b.kenna.io';

const tagNames = (rate) => (rate.tags || []).map((t) => (typeof t === 'string' ? t : t?.name || t?.code || '')).map((s) => s.toUpperCase());

/** Price actually charged online for a rate, in cents (promotions are the discounted online price). */
function rateCents(r) {
  const list = r.greenFeeWalking ?? r.greenFeeCart;
  const promo = r.promotion?.greenFeeWalking ?? r.promotion?.greenFeeCart;
  return promo != null && (list == null || promo < list) ? promo : list;
}

/**
 * Rates only some golfers can book: resident-only (RO), senior-only (SRO),
 * or named for residents, seniors, juniors, members and the like.
 * "Non-Resident" is the rate a visitor pays, so it counts as open.
 */
export function isRestrictedRate(r) {
  const tags = tagNames(r);
  if (tags.includes('RO') || tags.includes('SRO')) return true;
  const name = String(r.name || '');
  if (/non[\s-]?resident/i.test(name) && !/senior|junior|youth|member/i.test(name)) return false;
  return /resident|senior|junior|youth|student|military|veteran|member|league|employee|staff|pass\b/i.test(name);
}

/**
 * For one tee time, the price an ordinary visitor pays, per hole count.
 * Returns Map(holes -> { cents, cart, name, restrictedLess }).
 */
export function publicRates(rates) {
  const open = new Map();
  const cheapestAny = new Map();
  for (const r of rates || []) {
    const cents = rateCents(r);
    if (cents == null) continue;
    const any = cheapestAny.get(r.holes);
    if (any == null || cents < any) cheapestAny.set(r.holes, cents);
    if (isRestrictedRate(r)) continue;
    const prev = open.get(r.holes);
    if (!prev || cents < prev.cents) open.set(r.holes, { cents, cart: r.greenFeeWalking == null, name: r.name });
  }
  for (const [holes, r] of open) r.restrictedLess = cheapestAny.get(holes) < r.cents;
  return open;
}

function bookUrl(course, { date, players }, time, holes) {
  const base = new URL(course.booking_url);
  const q = new URLSearchParams({
    course: String(course.platform_ids.facility_id),
    date,
    golfers: String(players),
    ...(holes ? { holes: String(holes) } : {}),
    // TeeItUp narrows to exactly this minute when start = end on first load.
    start: time,
    end: time,
  });
  return `${base.origin}/?${q}`;
}

export async function fetchTimes(course, query) {
  const { facility_id, alias } = course.platform_ids;
  const { body } = await get(`${API}/v2/tee-times?date=${query.date}&facilityIds=${facility_id}`, {
    headers: { 'x-be-alias': alias },
  });
  if (!Array.isArray(body)) throw new Error(body?.error || 'unexpected response');

  const out = [];
  for (const day of body) {
    for (const slot of day.teetimes || []) {
      const time = localHHMM(slot.teetime);
      for (const [holes, r] of publicRates(slot.rates)) {
        const notes = [];
        if (/twilight/i.test(r.name || '')) notes.push('twilight');
        if (r.restrictedLess) notes.push('less for residents/seniors');
        out.push({
          time,
          price: r.cents / 100,
          priceNote: notes.join(' · ') || null,
          cartIncluded: r.cart,
          spots: slot.maxPlayers ?? null,
          holes: holes ?? null,
          bookUrl: bookUrl(course, query, time, holes),
          bookExact: true,
        });
      }
    }
  }
  return out;
}
