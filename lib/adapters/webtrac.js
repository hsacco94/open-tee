// WebTrac (Vermont Systems), used by Cambridge's Fresh Pond. The search page
// returns HTML with no prices and no spot count, so we search for the
// group size the user wants and keep the slots that come back.

import { get, usDate } from './http.js';

const cell = (row, title) => {
  const m = row.match(new RegExp(`data-title="${title}"[^>]*>([\\s\\S]*?)</td>`, 'i'));
  return m ? m[1].replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim() : '';
};

function to24h(text) {
  const m = text.match(/(\d{1,2}):(\d{2})\s*([ap])m/i);
  if (!m) return null;
  let h = Number(m[1]) % 12;
  if (m[3].toLowerCase() === 'p') h += 12;
  return `${String(h).padStart(2, '0')}:${m[2]}`;
}

export async function fetchTimes(course, { date, players, holes }) {
  if (holes === '18') return []; // online booking is 9 holes only
  const { webtrac_base, module, secondarycode } = course.platform_ids;
  const url =
    `${webtrac_base}search.html?Action=Start&SubAction=&module=${module}&display=Detail` +
    `&secondarycode=${secondarycode}&numberofplayers=${players}&begindate=${encodeURIComponent(usDate(date, '/'))}` +
    `&begintime=${encodeURIComponent('05:00AM')}&numberofholes=9`;
  const { body: html } = await get(url, { as: 'html' });
  if (/did not return any matching results/i.test(html)) return [];
  const table = html.match(/id="grwebsearch_output_table"[\s\S]*?<tbody>([\s\S]*?)<\/tbody>/i);
  if (!table) return [];

  return table[1]
    .split(/<tr[\s>]/i)
    .slice(1)
    .map((row) => ({ time: to24h(cell(row, 'Time')), status: cell(row, 'Status') }))
    .filter((r) => r.time && /available/i.test(r.status))
    .map((r) => ({ time: r.time, price: null, priceNote: null, cartIncluded: null, spots: null, holes: 9 }));
}
