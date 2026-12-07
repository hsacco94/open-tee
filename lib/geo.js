// Distance and location helpers.

const EARTH_RADIUS_MI = 3958.8;

/** Great-circle distance in miles between two {lat, lng} points. */
export function milesBetween(a, b) {
  const rad = (d) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_MI * Math.asin(Math.sqrt(h));
}

/** Look up a US ZIP code's centroid. Returns {lat, lng, label} or null. */
export async function geocodeZip(zip) {
  if (!/^\d{5}$/.test(zip)) return null;
  const res = await fetch(`https://api.zippopotam.us/us/${zip}`, {
    signal: AbortSignal.timeout(6000),
  });
  if (!res.ok) return null;
  const data = await res.json();
  const place = data.places?.[0];
  if (!place) return null;
  return {
    lat: Number(place.latitude),
    lng: Number(place.longitude),
    label: `${place['place name']}, ${place['state abbreviation']} ${zip}`,
  };
}
