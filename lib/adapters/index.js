// One adapter per booking platform. Each exports
//   fetchTimes(course, { date: 'YYYY-MM-DD', players: 1-4, holes: '9'|'18'|'any' })
// and resolves to [{ time: 'HH:MM', price, priceNote, cartIncluded, spots, holes, bookUrl? }].
// A course whose platform has no adapter (or is marked platform_blocked)
// shows as "not connected yet" with a link to book on its own site.
//
// Not connected on purpose: Club Prophet (Cloudflare challenge) and TenFore
// (reCAPTCHA). Open Tee doesn't get around bot protection.

import * as teeitup from './teeitup.js';
import * as foreup from './foreup.js';
import * as chronogolf from './chronogolf.js';
import * as teesnap from './teesnap.js';
import * as webtrac from './webtrac.js';

export const adapters = { teeitup, foreup, chronogolf, teesnap, webtrac };
