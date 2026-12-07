import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { milesBetween } from '../lib/geo.js';
import { difficultyFor } from '../lib/difficulty.js';
import { searchTeeTimes, allCourses } from '../lib/search.js';
import { publicRates, isRestrictedRate } from '../lib/adapters/teeitup.js';
import { timeOfDay } from '../lib/adapters/foreup.js';
import { courseUrl as chronoUrl } from '../lib/adapters/chronogolf.js';

const cambridge = { lat: 42.3601, lng: -71.0942 };

test('milesBetween: Cambridge to Worcester is about 38 miles', () => {
  const d = milesBetween(cambridge, { lat: 42.2626, lng: -71.8023 });
  assert.ok(d > 36 && d < 40, `got ${d}`);
});

test('difficulty buckets by slope', () => {
  assert.equal(difficultyFor({ slope: 105 }).level, 'easy');
  assert.equal(difficultyFor({ slope: 118 }).level, 'moderate');
  assert.equal(difficultyFor({ slope: 127 }).level, 'challenging');
  assert.equal(difficultyFor({ slope: 140 }).level, 'hard');
  assert.equal(difficultyFor({ slope: null }).level, 'unrated');
});

test('TeeItUp: visitors get the non-resident rate, not a senior or resident one', () => {
  // Real rate list from Unicorn, 2026-12-07 6:48am (list $100, online promo prices).
  const rates = [
    { name: 'Prepaid - Non Resident', tags: ['WR', '9'], holes: 9, greenFeeWalking: 10000, promotion: { greenFeeWalking: 3000 } },
    { name: 'Prepaid - Resident', tags: ['WR', '9'], holes: 9, greenFeeWalking: 10000, promotion: { greenFeeWalking: 2800 } },
    { name: 'Prepaid Non-Resident Senior', tags: ['WR', 'SRO', '9'], holes: 9, greenFeeWalking: 10000, promotion: { greenFeeWalking: 2700 } },
    { name: 'Prepaid Resident Senior', tags: ['RO', 'WR', 'SRO', '9'], holes: 9, greenFeeWalking: 10000, promotion: { greenFeeWalking: 2500 } },
  ];
  const best = publicRates(rates).get(9);
  assert.equal(best.cents, 3000);
  assert.equal(best.restrictedLess, true);
  assert.equal(isRestrictedRate({ name: 'Walking', tags: [] }), false);
  assert.equal(isRestrictedRate({ name: 'Junior Twilight', tags: [] }), true);
});

test('foreUP time-of-day window always contains the tee time', () => {
  // foreUP: morning ends 10:59, midday 10:00-14:59, evening from 14:00.
  assert.equal(timeOfDay('07:00'), 'morning');
  assert.equal(timeOfDay('10:50'), 'morning');
  assert.equal(timeOfDay('11:00'), 'midday');
  assert.equal(timeOfDay('14:50'), 'midday');
  assert.equal(timeOfDay('15:00'), 'evening');
});

test('Chronogolf link carries course, holes, date and one player type per golfer', () => {
  const url = chronoUrl(
    { holes: 18, platform_ids: { slug: 'stow-acres-country-club', course_id: 27974, affiliation_type_id: 146786, nb_holes: 18 } },
    { date: '2026-12-07', players: 2 },
  );
  assert.match(url, /course_id=27974&nb_holes=18&date=2026-12-07&affiliation_type_ids=146786,146786$/);
});

test('search keeps courses inside the radius, sorted by distance, and drops times already past today', async () => {
  const stub = async () => ({ status: 'ok', times: [
    { time: '08:00', price: 40, spots: 4, holes: 18 },
    { time: '15:30', price: 30, spots: 4, holes: 18 },
  ] });
  const now = new Date('2026-12-07T17:00:00Z'); // noon Eastern
  const r = await searchTeeTimes({ origin: cambridge, radius: 15, date: '2026-12-07', players: 2, holes: 'any' }, { fetchTimes: stub, now });
  assert.ok(r.courses.length > 0);
  assert.ok(r.courses.every((c) => c.distance <= 15));
  const ds = r.courses.map((c) => c.distance);
  assert.deepEqual(ds, [...ds].sort((a, b) => a - b));
  assert.ok(r.teeTimes.every((t) => t.time === '15:30'), 'morning times on today should be gone');

  const tomorrow = await searchTeeTimes({ origin: cambridge, radius: 15, date: '2026-12-08', players: 2, holes: 'any' }, { fetchTimes: stub, now });
  assert.ok(tomorrow.teeTimes.some((t) => t.time === '08:00'));
});

test('every course on file has coordinates', () => {
  for (const c of allCourses()) assert.ok(Number.isFinite(c.lat) && Number.isFinite(c.lng), c.id);
});

test('vercel.json is valid JSON', async () => {
  JSON.parse(await readFile(new URL('../vercel.json', import.meta.url), 'utf8'));
});
