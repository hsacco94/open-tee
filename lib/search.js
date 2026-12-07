// Core search: pick the courses inside the radius, ask each one's booking
// system for tee times in parallel, and merge everything into one list.

import courses from './courses.json' with { type: 'json' };
import { milesBetween } from './geo.js';
import { difficultyFor } from './difficulty.js';
import { adapters } from './adapters/index.js';

const COURSE_TIMEOUT_MS = 9000;
const CACHE_TTL_MS = 5 * 60 * 1000;
const cache = new Map(); // key -> { at, value }

export function allCourses() {
  return courses.filter((c) => c.lat != null && c.lng != null);
}

function withTimeout(promise, ms) {
  let timer;
  return Promise.race([
    promise,
    new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error(`no answer after ${ms / 1000}s`)), ms);
    }),
  ]).finally(() => clearTimeout(timer));
}

async function liveTimes(course, query) {
  const adapter = adapters[course.platform];
  if (!adapter || course.platform_blocked) return { status: 'not_connected', times: [] };
  const key = `${course.id}|${query.date}|${query.players}|${query.holes}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) return hit.value;
  try {
    const times = await withTimeout(adapter.fetchTimes(course, query), COURSE_TIMEOUT_MS);
    const value = { status: times.length ? 'ok' : 'none', times };
    cache.set(key, { at: Date.now(), value });
    return value;
  } catch (err) {
    return { status: err.blocked ? 'blocked' : 'error', error: String(err.message || err), times: [] };
  }
}

/** Current time in Eastern as { date: 'YYYY-MM-DD', hhmm: 'HH:MM' }. */
function easternNow(now = new Date()) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
      .formatToParts(now).map((x) => [x.type, x.value]),
  );
  return { date: `${p.year}-${p.month}-${p.day}`, hhmm: `${p.hour}:${p.minute}` };
}

function matchesQuery(t, { players, holes }, now) {
  if (now && t.time <= now) return false; // already teed off today
  if (t.spots != null && t.spots < players) return false;
  if (holes !== 'any' && t.holes != null && String(t.holes) !== holes) return false;
  return true;
}

/**
 * @param {{origin:{lat:number,lng:number}, radius:number, date:string,
 *          players:number, holes:'9'|'18'|'any'}} query
 * @param {{fetchTimes?: Function, now?: Date}} [deps]  injectable for tests
 */
export async function searchTeeTimes(query, { fetchTimes = liveTimes, now = new Date() } = {}) {
  const east = easternNow(now);
  const cutoff = query.date === east.date ? east.hhmm : null;
  const nearby = allCourses()
    .map((c) => ({ course: c, distance: milesBetween(query.origin, c) }))
    .filter((x) => x.distance <= query.radius)
    .sort((a, b) => a.distance - b.distance);

  const results = await Promise.all(
    nearby.map(async ({ course, distance }) => {
      const r = await fetchTimes(course, query);
      const times = r.times.filter((t) => matchesQuery(t, query, cutoff));
      const adapter = adapters[course.platform];
      const courseLink = (adapter?.courseUrl && !course.platform_blocked && adapter.courseUrl(course, query)) || course.booking_url || course.website || null;
      return {
        course: {
          id: course.id,
          name: course.name,
          town: course.town,
          lat: course.lat,
          lng: course.lng,
          distance: Math.round(distance * 10) / 10,
          holes: course.holes ?? null,
          par: course.par ?? null,
          yardage: course.yardage ?? null,
          difficulty: difficultyFor(course),
          platform: course.platform,
          bookingUrl: courseLink,
          status: r.status === 'ok' && !times.length ? 'none' : r.status,
          error: r.error ?? null,
          count: times.length,
        },
        times,
      };
    }),
  );

  const teeTimes = results.flatMap(({ course, times }) =>
    times.map((t) => ({
      courseId: course.id,
      time: t.time,
      price: t.price ?? null,
      priceNote: t.priceNote ?? null,
      cartIncluded: t.cartIncluded ?? null,
      spots: t.spots ?? null,
      holes: t.holes ?? null,
      bookUrl: t.bookUrl || course.bookingUrl,
      bookExact: !!(t.bookUrl && t.bookExact),
    })),
  );
  teeTimes.sort((a, b) => a.time.localeCompare(b.time));

  return {
    date: query.date,
    radius: query.radius,
    origin: query.origin,
    courses: results.map((r) => r.course),
    teeTimes,
  };
}
