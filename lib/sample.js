// Sample tee times, for trying the interface when courses are closed
// (New England winters) or a booking system is down. Always labeled as
// sample data in the API response and the UI; never mixed with live times.

function seededRandom(seedText) {
  let h = 2166136261;
  for (const ch of seedText) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return () => {
    h += 0x6d2b79f5;
    let t = h;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function sampleTeeTimes(course, { date, players, holes }) {
  const rand = seededRandom(`${course.id}|${date}`);
  const weekend = [0, 6].includes(new Date(`${date}T12:00:00`).getDay());
  // Base 18-hole walking rate, loosely scaled by how premium the course is.
  const base = 35 + Math.round(((course.slope ?? 118) - 105) * 1.6) + (weekend ? 15 : 0) + Math.round(rand() * 20);
  const interval = rand() < 0.5 ? 8 : 10;
  const times = [];
  for (let m = 6 * 60 + 30; m <= 17 * 60; m += interval) {
    if (rand() < 0.62) continue; // most slots already booked
    const spots = 1 + Math.floor(rand() * 4);
    if (spots < players) continue;
    const isNine = course.holes === 9 || holes === '9' || (holes !== '18' && rand() < 0.15);
    if (isNine && holes === '18') continue;
    let price = isNine ? Math.round(base * 0.6) : base;
    if (m >= 15 * 60) price = Math.round(price * 0.7); // twilight
    times.push({
      time: `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`,
      price,
      priceNote: m >= 15 * 60 ? 'twilight' : null,
      cartIncluded: rand() < 0.4,
      spots,
      holes: isNine ? 9 : 18,
    });
  }
  return times;
}
