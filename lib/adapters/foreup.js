// foreUP. JSON, dollars, local time. Public "booking classes" change with the
// season, so if the stored one stops working we re-read them from the
// course's booking page.

import { get, usDate, money } from './http.js';

const BASE = 'https://foreupsoftware.com/index.php';
const classCache = new Map(); // course id -> booking class discovered at runtime

async function discoverPublicClass(course) {
  const { course_id, schedule_id } = course.platform_ids;
  const { body: html } = await get(`${BASE}/booking/${course_id}/${schedule_id}`, { as: 'html' });
  const m = html.match(/"booking_classes"\s*:\s*(\[[\s\S]*?\])\s*[,}]/);
  if (!m) return null;
  try {
    const classes = JSON.parse(m[1]);
    const open = classes.filter((c) => String(c.online_booking_protected) === '0');
    const pick = open.find((c) => !/senior|junior|resident(?!.*non)/i.test(c.name || '')) || open[0];
    return pick ? String(pick.booking_class_id ?? pick.id) : null;
  } catch {
    return null;
  }
}

async function timesFor(course, date, bookingClass) {
  const { schedule_id } = course.platform_ids;
  const url =
    `${BASE}/api/booking/times?time=all&date=${usDate(date)}&holes=all&players=0` +
    `&booking_class=${bookingClass}&schedule_id=${schedule_id}&schedule_ids[]=${schedule_id}&specials_only=0&api_key=no_limits`;
  const { body } = await get(url, { okStatuses: [400, 401, 403] });
  return Array.isArray(body) ? body : null;
}

export async function fetchTimes(course, { date }) {
  let bookingClass = classCache.get(course.id) || String(course.platform_ids.booking_class);
  let rows = await timesFor(course, date, bookingClass);
  if (rows === null) {
    const found = await discoverPublicClass(course);
    if (found && found !== bookingClass) {
      classCache.set(course.id, found);
      rows = await timesFor(course, date, found);
    }
  }
  if (rows === null) throw new Error('booking class rejected');

  const out = [];
  for (const r of rows) {
    const time = String(r.time).slice(11, 16);
    const options = [];
    if (money(r.green_fee_18) > 0) options.push({ holes: 18, fee: r.green_fee_18, cart: r.cart_fee_18, spots: r.available_spots_18 });
    if (money(r.green_fee_9) > 0) options.push({ holes: 9, fee: r.green_fee_9, cart: r.cart_fee_9, spots: r.available_spots_9 });
    if (!options.length) options.push({ holes: Number(r.holes) || null, fee: r.green_fee, cart: r.cart_fee, spots: r.available_spots });
    for (const o of options) {
      const cart = money(o.cart);
      out.push({
        time,
        price: money(o.fee),
        priceNote: cart ? `cart +$${Math.round(cart)}` : null,
        cartIncluded: false,
        spots: o.spots ?? r.available_spots ?? null,
        holes: o.holes,
      });
    }
  }
  return out;
}
