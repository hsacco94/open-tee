// Shared request helpers. Every call is a plain GET with a normal browser
// User-Agent, the same request the course's own booking widget makes.

export const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';

export async function get(url, { headers = {}, as = 'json', okStatuses = [] } = {}) {
  const res = await fetch(url, {
    headers: { 'User-Agent': UA, Accept: as === 'json' ? 'application/json' : 'text/html', ...headers },
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok && !okStatuses.includes(res.status)) {
    const botWall = [403, 429, 503].includes(res.status) && /cloudflare|akamai/i.test(res.headers.get('server') || '');
    const err = new Error(botWall ? 'blocked by bot protection' : `HTTP ${res.status}`);
    err.blocked = botWall;
    throw err;
  }
  const body = as === 'json' ? await res.json().catch(() => null) : await res.text();
  return { status: res.status, body };
}

/** 'YYYY-MM-DD' -> 'MM-DD-YYYY' (or with another separator). */
export function usDate(iso, sep = '-') {
  const [y, m, d] = iso.split('-');
  return [m, d, y].join(sep);
}

/** ISO timestamp (UTC) -> 'HH:MM' in the given time zone. */
export function localHHMM(isoUtc, timeZone = 'America/New_York') {
  return new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(isoUtc));
}

export const money = (n) => (n == null || n === '' || Number.isNaN(Number(n)) ? null : Math.round(Number(n) * 100) / 100);
