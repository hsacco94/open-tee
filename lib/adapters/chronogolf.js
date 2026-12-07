// Chronogolf (Lightspeed Golf). JSON, dollars, local time. There's no open-spot
// count: we ask for the group size the user wants and keep the slots it fits.

import { get, money } from './http.js';

const lanes = new Map(); // club id -> tail of that club's request chain
function queued(key, task) {
  const run = (lanes.get(key) || Promise.resolve()).then(task, task);
  lanes.set(key, run.catch(() => {}).then(() => new Promise((r) => setTimeout(r, 400))));
  return run;
}

/**
 * Chronogolf's booking widget reads course, holes, date and player types from
 * the URL hash and opens on the time list for exactly that search. It can't
 * preselect one time, so the golfer picks the time from that list.
 */
export function courseUrl(course, { date, players }) {
  const { slug, course_id, affiliation_type_id, nb_holes } = course.platform_ids;
  const aff = Array.from({ length: players }, () => affiliation_type_id).join(',');
  return (
    `https://www.chronogolf.com/club/${slug}/widget?medium=widget&source=club` +
    `#?course_id=${course_id}&nb_holes=${nb_holes || course.holes || 18}&date=${date}&affiliation_type_ids=${aff}`
  );
}

export async function fetchTimes(course, query) {
  const { date, players, holes } = query;
  const { club_id, course_id, affiliation_type_id, nb_holes } = course.platform_ids;
  const courseHoles = nb_holes || course.holes || 18;
  const link = courseUrl(course, query);
  if (holes !== 'any' && Number(holes) !== courseHoles) return [];

  const aff = Array.from({ length: players }, () => `affiliation_type_ids[]=${affiliation_type_id}`).join('&');
  const url = `https://www.chronogolf.com/marketplace/clubs/${club_id}/teetimes?date=${date}&course_id=${course_id}&nb_holes=${courseHoles}&${aff}`;
  // 422 = outside the public booking window, which just means "nothing yet".
  // Chronogolf sits behind Cloudflare, which sometimes blocks server requests
  // as bots. When it does, the course falls back to a link; we don't try to
  // get around it. Same-club calls are spaced out to stay polite.
  const { status, body } = await queued(club_id, () => get(url, { okStatuses: [422] }));
  if (status === 422) return [];
  if (!Array.isArray(body)) throw new Error('unexpected response');

  return body
    .filter((t) => !t.out_of_capacity && !t.frozen)
    .map((t) => {
      const fee = t.green_fees?.[0];
      const cart = money(fee?.half_cart);
      return {
        time: String(t.start_time).slice(0, 5),
        price: money(fee?.green_fee ?? fee?.price),
        priceNote: cart ? `cart +$${Math.round(cart)}` : null,
        cartIncluded: false,
        spots: null, // only know that the requested group fits
        holes: courseHoles,
        bookUrl: link,
        bookExact: false,
      };
    });
}
