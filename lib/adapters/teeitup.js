// TeeItUp (GolfNow's "Kenna" booking engine). JSON, prices in cents, times in UTC.

import { get, localHHMM } from './http.js';

const API = 'https://phx-api-be-east-1b.kenna.io';

const tagNames = (rate) => (rate.tags || []).map((t) => (typeof t === 'string' ? t : t?.name || t?.code || '')).map((s) => s.toUpperCase());

export async function fetchTimes(course, { date }) {
  const { facility_id, alias } = course.platform_ids;
  const { body } = await get(`${API}/v2/tee-times?date=${date}&facilityIds=${facility_id}`, {
    headers: { 'x-be-alias': alias },
  });
  if (!Array.isArray(body)) throw new Error(body?.error || 'unexpected response');

  const out = [];
  for (const day of body) {
    for (const slot of day.teetimes || []) {
      // Cheapest rate anyone can book, per hole count (skip resident-only rates).
      const best = new Map();
      for (const r of slot.rates || []) {
        if (tagNames(r).includes('RO')) continue;
        // A "promotion" is the discounted price actually charged online.
        const list = r.greenFeeWalking ?? r.greenFeeCart;
        const promo = r.promotion?.greenFeeWalking ?? r.promotion?.greenFeeCart;
        const cents = promo != null && (list == null || promo < list) ? promo : list;
        if (cents == null) continue;
        const prev = best.get(r.holes);
        if (!prev || cents < prev.cents) best.set(r.holes, { cents, cart: r.greenFeeWalking == null, name: r.name });
      }
      for (const [holes, r] of best) {
        out.push({
          time: localHHMM(slot.teetime),
          price: r.cents / 100,
          priceNote: /twilight/i.test(r.name || '') ? 'twilight' : null,
          cartIncluded: r.cart,
          spots: slot.maxPlayers ?? null,
          holes: holes ?? null,
        });
      }
    }
  }
  return out;
}
