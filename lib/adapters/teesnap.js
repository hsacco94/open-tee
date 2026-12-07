// Teesnap. JSON, dollars as strings, local time. Open spots are worked out
// from the bookings in each slot. The response also carries other golfers'
// booking details; we only count them and keep nothing else.

import { get, money } from './http.js';

const ROUND = { NINE_HOLE: 9, EIGHTEEN_HOLE: 18 };

export async function fetchTimes(course, { date, players, holes }) {
  const { subdomain, course_id } = course.platform_ids;
  const askHoles = holes === '9' ? 9 : 18;
  const askPlayers = Math.max(players, 2); // online booking needs at least 2
  const url = `https://${subdomain}.api.teesnap.net/api/bookingsite/teetimes-day?course=${course_id}&date=${date}&players=${askPlayers}&holes=${askHoles}&addons=off`;
  const { body } = await get(url);
  const day = body?.teeTimes;
  if (!day) throw new Error('unexpected response');

  const golfersByBooking = new Map((day.bookings || []).map((b) => [b.bookingId, (b.golfers || []).length]));

  const out = [];
  for (const slot of day.teeTimes || []) {
    const sections = slot.teeOffSections || [];
    if (sections.some((s) => s.isHeld)) continue;
    const ids = new Set(sections.flatMap((s) => s.bookings || []));
    const taken = [...ids].reduce((n, id) => n + (golfersByBooking.get(id) || 0), 0);
    const spots = Math.max(0, 4 - taken);
    if (spots === 0) continue;
    const time = String(slot.teeTime).slice(11, 16);
    for (const p of slot.prices || []) {
      const h = ROUND[p.roundType];
      if (!h || (holes !== 'any' && Number(holes) !== h)) continue;
      const price = money(p.price);
      const withCart = money(p.priceWithAddOn);
      out.push({
        time,
        price,
        priceNote: withCart && price ? `cart +$${Math.round(withCart - price)}` : null,
        cartIncluded: false,
        spots,
        holes: h,
      });
    }
  }
  return out;
}
