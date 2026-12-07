// Open Tee front end: run a search, then filter and sort the merged list
// in the browser so changing filters is instant.

const $ = (sel) => document.querySelector(sel);
const form = $('#search');
const STORE_KEY = 'open-tee:last-search';
const DIFF_ORDER = { easy: 1, moderate: 2, challenging: 3, hard: 4, unrated: 5 };

let coords = null; // set by "Use my location"
let data = null; // last API response
let courseById = new Map();

// ---------- setup ----------

function todayISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function hourLabel(h) {
  if (h === 0 || h === 24) return '12 am';
  if (h === 12) return 'noon';
  return h < 12 ? `${h} am` : `${h - 12} pm`;
}

function initTimeWindow() {
  for (const [id, def] of [['#from', 5], ['#to', 20]]) {
    const sel = $(id);
    for (let h = 5; h <= 20; h++) sel.add(new Option(hourLabel(h), h, false, h === def));
  }
}

function restore() {
  $('#date').value = todayISO();
  $('#date').min = todayISO();
  try {
    const s = JSON.parse(localStorage.getItem(STORE_KEY) || 'null');
    if (!s) return;
    if (s.zip) $('#zip').value = s.zip;
    if (s.radius) $('#radius').value = s.radius;
    if (s.players) form.querySelector(`[name=players][value="${s.players}"]`)?.click();
    if (s.holes) form.querySelector(`[name=holes][value="${s.holes}"]`)?.click();
    if (s.date && s.date >= todayISO()) $('#date').value = s.date;
  } catch { /* ignore a bad saved search */ }
  $('#radius-out').textContent = $('#radius').value;
}

// ---------- search ----------

function readForm() {
  const fd = new FormData(form);
  return {
    zip: String(fd.get('zip') || '').trim(),
    date: fd.get('date') || todayISO(),
    players: fd.get('players'),
    holes: fd.get('holes'),
    radius: fd.get('radius'),
    sample: $('#sample').checked,
  };
}

async function runSearch() {
  const q = readForm();
  const params = new URLSearchParams({ date: q.date, players: q.players, holes: q.holes, radius: q.radius });
  if (coords) {
    params.set('lat', coords.lat.toFixed(4));
    params.set('lng', coords.lng.toFixed(4));
  } else if (/^\d{5}$/.test(q.zip)) {
    params.set('zip', q.zip);
  } else {
    return showError('Enter a 5-digit ZIP code, or use your location.');
  }
  if (q.sample) params.set('sample', '1');
  localStorage.setItem(STORE_KEY, JSON.stringify(q));

  showError(null);
  $('#results').hidden = true;
  $('#loading').hidden = false;
  $('#go').disabled = true;
  $('#loading-text').textContent = `Checking every tee sheet within ${q.radius} miles…`;
  try {
    const res = await fetch(`/api/teetimes?${params}`);
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(body.error || `Search failed (${res.status}).`);
    data = body;
    courseById = new Map(data.courses.map((c) => [c.id, c]));
    resetPriceFilter();
    render();
    $('#results').hidden = false;
  } catch (err) {
    showError(err.message);
  } finally {
    $('#loading').hidden = true;
    $('#go').disabled = false;
  }
}

function showError(msg) {
  $('#error').hidden = !msg;
  $('#error').textContent = msg || '';
}

// ---------- filtering & sorting ----------

function resetPriceFilter() {
  const prices = data.teeTimes.map((t) => t.price).filter((p) => p != null);
  const top = prices.length ? Math.ceil(Math.max(...prices) / 5) * 5 : 200;
  const slider = $('#maxprice');
  slider.max = Math.max(top, 25);
  slider.value = slider.max;
  updatePriceLabel();
}

function updatePriceLabel() {
  const s = $('#maxprice');
  $('#maxprice-out').textContent = Number(s.value) >= Number(s.max) ? 'any' : `$${s.value}`;
}

function filtered() {
  const from = Number($('#from').value);
  const to = Number($('#to').value);
  const maxPrice = Number($('#maxprice').value);
  const priceCap = maxPrice >= Number($('#maxprice').max) ? Infinity : maxPrice;
  const levels = new Set([...document.querySelectorAll('#diff-chips input:checked')].map((i) => i.value));

  const list = data.teeTimes.filter((t) => {
    const c = courseById.get(t.courseId);
    const h = Number(t.time.slice(0, 2)) + Number(t.time.slice(3, 5)) / 60;
    if (h < from || h > to) return false;
    if (t.price != null && t.price > priceCap) return false;
    if (!levels.has(c.difficulty.level)) return false;
    return true;
  });

  const sort = $('#sort').value;
  const byTime = (a, b) => a.time.localeCompare(b.time);
  const cmp = {
    time: byTime,
    price: (a, b) => (a.price ?? 1e9) - (b.price ?? 1e9) || byTime(a, b),
    distance: (a, b) => courseById.get(a.courseId).distance - courseById.get(b.courseId).distance || byTime(a, b),
    easy: (a, b) => diffScore(a) - diffScore(b) || byTime(a, b),
    hard: (a, b) => diffScore(b, true) - diffScore(a, true) || byTime(a, b),
  }[sort];
  return list.sort(cmp);
}

function diffScore(t, hardFirst = false) {
  const d = courseById.get(t.courseId).difficulty;
  if (d.slope == null) return hardFirst ? -1 : 999; // unrated always last
  return d.slope;
}

// ---------- rendering ----------

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);

function fmtTime(hhmm) {
  let [h, m] = hhmm.split(':').map(Number);
  const ampm = h >= 12 ? 'pm' : 'am';
  h = h % 12 || 12;
  return `${h}:${String(m).padStart(2, '0')}<span class="ampm">${ampm}</span>`;
}

function fmtDate(iso) {
  return new Date(`${iso}T12:00:00`).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
}

function spotsDots(n) {
  if (n == null) return '<span class="muted">—</span>';
  return `<span class="spots" title="${n} open spot${n === 1 ? '' : 's'}">${[1, 2, 3, 4].map((i) => `<i class="${i <= n ? 'on' : ''}"></i>`).join('')}</span>`;
}

function render() {
  const rows = filtered();
  const live = data.courses.filter((c) => c.status === 'ok').length;
  const where = data.origin.label || 'you';

  $('#sample-banner').hidden = !data.sample;
  $('#summary').innerHTML =
    `${rows.length.toLocaleString()} tee time${rows.length === 1 ? '' : 's'}` +
    `${data.teeTimes.length !== rows.length ? ` <span class="muted">of ${data.teeTimes.length}</span>` : ''}` +
    ` at ${live} course${live === 1 ? '' : 's'}` +
    `<small>${esc(fmtDate(data.date))} · within ${data.radius} miles of ${esc(where)}</small>`;

  let lastHour = null;
  $('#rows').innerHTML = rows
    .map((t) => {
      const c = courseById.get(t.courseId);
      const d = c.difficulty;
      const hour = t.time.slice(0, 2);
      const brk = $('#sort').value === 'time' && lastHour !== null && hour !== lastHour;
      lastHour = hour;
      const priceNotes = [t.cartIncluded === true ? 'cart incl.' : t.cartIncluded === false ? 'walking' : null, t.priceNote]
        .filter(Boolean).join(' · ');
      return `<tr class="${brk ? 'hour-break' : ''}">
        <td class="t-time">${fmtTime(t.time)}</td>
        <td class="t-course"><strong>${esc(c.name)}</strong><span>${esc(c.town)}<span class="mob"> · ${c.distance} mi</span></span></td>
        <td class="num t-miles">${c.distance}</td>
        <td class="t-diff"><span class="diff d-${d.level}" title="${d.slope ? `Slope ${d.slope}${d.rating ? `, rating ${d.rating}` : ''}` : 'No slope rating on file'}"><i></i>${d.label}${d.slope ? ` <small>${d.slope}</small>` : ''}</span></td>
        <td class="num t-holes">${t.holes ?? '—'}</td>
        <td class="num t-spots">${spotsDots(t.spots)}</td>
        <td class="num t-price">${t.price != null ? `$${Math.round(t.price)}` : '<span class="muted">see site</span>'}${priceNotes ? `<small>${esc(priceNotes)}</small>` : ''}</td>
        <td class="t-book">${t.bookUrl ? `<a class="book" href="${esc(t.bookUrl)}" target="_blank" rel="noopener">Book ↗</a>` : ''}</td>
      </tr>`;
    })
    .join('');

  const empty = $('#empty');
  empty.hidden = rows.length > 0;
  $('#table').hidden = rows.length === 0;
  if (!rows.length) {
    if (!data.courses.length) empty.textContent = `No courses on file within ${data.radius} miles. Try a wider radius.`;
    else if (data.teeTimes.length) empty.textContent = 'Nothing matches these filters. Widen the time window, price, or difficulty.';
    else if (!data.sample) empty.innerHTML = `No open tee times came back for ${esc(fmtDate(data.date))}. Plenty of New England courses close for the winter. Try a spring date, or tick “Show sample times” to see how it works.`;
    else empty.textContent = 'No sample tee times for this search.';
  }

  renderCourses();
}

function renderCourses() {
  const statusText = (c) => {
    switch (c.status) {
      case 'ok': return `<span class="status ok">${c.count} time${c.count === 1 ? '' : 's'}</span>`;
      case 'none': return `<span class="status none">none open</span>`;
      case 'error': return `<span class="status error" title="${esc(c.error)}">didn’t respond</span>`;
      case 'blocked': return `<span class="status not_connected" title="This course's booking system blocked the request">blocked · ${c.bookingUrl ? `<a href="${esc(c.bookingUrl)}" target="_blank" rel="noopener">check on its site ↗</a>` : 'check its site'}</span>`;
      default: return `<span class="status not_connected">${c.bookingUrl ? `<a href="${esc(c.bookingUrl)}" target="_blank" rel="noopener">check on its site ↗</a>` : 'not connected yet'}</span>`;
    }
  };
  const counts = data.courses.reduce((m, c) => ((m[c.status] = (m[c.status] || 0) + 1), m), {});
  const parts = [`${data.courses.length} courses within ${data.radius} mi`];
  const linkOnly = (counts.not_connected || 0) + (counts.blocked || 0);
  if (linkOnly) parts.push(`${linkOnly} you'll need to check on their own sites`);
  if (counts.error) parts.push(`${counts.error} didn’t respond`);
  $('#courses-summary').textContent = `Courses searched: ${parts.join(' · ')}`;
  $('#course-list').innerHTML = data.courses
    .map((c) => `<li><span class="c-name">${esc(c.name)} <span>${esc(c.town)} · ${c.distance} mi${c.difficulty.slope ? ` · slope ${c.difficulty.slope}` : ''}</span></span>${statusText(c)}</li>`)
    .join('');
}

// ---------- events ----------

form.addEventListener('submit', (e) => {
  e.preventDefault();
  runSearch();
});
$('#radius').addEventListener('input', (e) => ($('#radius-out').textContent = e.target.value));
$('#zip').addEventListener('input', () => {
  coords = null;
  $('#locate').classList.remove('is-set');
  $('#locate span').textContent = 'Use my location';
});
$('#locate').addEventListener('click', () => {
  if (!navigator.geolocation) return showError('This browser can’t share its location. Enter a ZIP code instead.');
  $('#locate span').textContent = 'Locating…';
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      coords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
      $('#zip').value = '';
      $('#locate').classList.add('is-set');
      $('#locate span').textContent = 'Using your location';
      runSearch();
    },
    () => {
      $('#locate span').textContent = 'Use my location';
      showError('Couldn’t get your location. Enter a ZIP code instead.');
    },
    { timeout: 10000, maximumAge: 600000 },
  );
});

for (const el of ['#sort', '#from', '#to']) $(el).addEventListener('change', () => data && render());
$('#maxprice').addEventListener('input', () => { updatePriceLabel(); if (data) render(); });
$('#diff-chips').addEventListener('change', () => data && render());
$('#sample').addEventListener('change', () => data && runSearch());

initTimeWindow();
restore();
