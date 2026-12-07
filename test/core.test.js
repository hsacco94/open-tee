import { test } from 'node:test';
import assert from 'node:assert/strict';
import { milesBetween } from '../lib/geo.js';
import { difficultyFor } from '../lib/difficulty.js';
import { sampleTeeTimes } from '../lib/sample.js';
import { searchTeeTimes, allCourses } from '../lib/search.js';

const cambridge = { lat: 42.3601, lng: -71.0942 };

test('milesBetween: Cambridge to Worcester is about 40 miles', () => {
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

test('sample times respect players and holes, and never give a 9-hole course 18-hole times', () => {
  const nine = { id: 'x', holes: 9, slope: 110 };
  for (const t of sampleTeeTimes(nine, { date: '2027-05-01', players: 3, holes: 'any' })) {
    assert.equal(t.holes, 9);
    assert.ok(t.spots >= 3);
  }
  assert.equal(sampleTeeTimes(nine, { date: '2027-05-01', players: 1, holes: '18' }).length, 0);
});

test('search only returns courses inside the radius, sorted by distance', async () => {
  const r = await searchTeeTimes({ origin: cambridge, radius: 15, date: '2027-05-01', players: 2, holes: 'any', sample: true });
  assert.ok(r.courses.every((c) => c.distance <= 15));
  const ds = r.courses.map((c) => c.distance);
  assert.deepEqual(ds, [...ds].sort((a, b) => a - b));
  assert.ok(r.teeTimes.every((t) => r.courses.some((c) => c.id === t.courseId)));
});

test('every course on file has coordinates', () => {
  for (const c of allCourses()) {
    assert.ok(Number.isFinite(c.lat) && Number.isFinite(c.lng), c.id);
  }
});

test('vercel.json is valid JSON', async () => {
  const { readFile } = await import('node:fs/promises');
  JSON.parse(await readFile(new URL('../vercel.json', import.meta.url), 'utf8'));
});
