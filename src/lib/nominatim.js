/**
 * OpenStreetMap Nominatim Geocoding helper (strictly policy-compliant):
 * - Triggered ONLY when user explicitly submits search (never on keystroke / autocomplete)
 * - Strictly rate-limited to at most 1 request per 1.1 seconds across the entire app
 * - Browsers send HTTP Referer automatically for identification (do NOT strip Referer);
 *   no custom CORS-triggering headers added in browser fetches so Nominatim CORS succeeds cleanly.
 * - Includes in-memory query cache to avoid duplicate hits.
 */

export const NOMINATIM_ENDPOINT = 'https://nominatim.openstreetmap.org/search';
export const NOMINATIM_MIN_INTERVAL_MS = 1100;
export const NOMINATIM_APP_ID = 'KSL-Kutumba-Samithi/1.0 (+https://ksl-kutumba-samithi.vercel.app)';

let lastRequestAtMs = 0;
const queryCache = new Map();

export function __resetNominatimStateForTest() {
  lastRequestAtMs = 0;
  queryCache.clear();
}

export async function searchNominatimPlaces(
  rawQuery,
  {
    fetchImpl = typeof fetch === 'function' ? fetch : null,
    nowFn = () => Date.now(),
  } = {}
) {
  const query = String(rawQuery || '').trim();
  if (query.length < 2) {
    throw new Error('Enter at least 2 characters to search a place.');
  }

  const cacheKey = query.toLowerCase();
  if (queryCache.has(cacheKey)) {
    return queryCache.get(cacheKey);
  }

  if (!fetchImpl) {
    throw new Error('Location search is unavailable in this browser.');
  }

  const now = nowFn();
  if (lastRequestAtMs > 0 && now - lastRequestAtMs < NOMINATIM_MIN_INTERVAL_MS) {
    throw new Error('Please wait a second before searching again.');
  }

  lastRequestAtMs = now;

  const params = new URLSearchParams({
    q: query,
    format: 'jsonv2',
    limit: '5',
    addressdetails: '1',
    // Bias toward Bengaluru / Kumaraswamy Layout without excluding trips elsewhere
    viewbox: '77.40,13.15,77.80,12.80',
    bounded: '0',
    'accept-language': 'en',
  });

  const url = `${NOMINATIM_ENDPOINT}?${params.toString()}`;
  const res = await fetchImpl(url, {
    method: 'GET',
    headers: {
      Accept: 'application/json',
    },
  });

  if (res.status === 429) {
    throw new Error('Map search is busy right now. Please wait a few seconds or drag the pin.');
  }
  if (!res.ok) {
    throw new Error('Could not search places right now. You can still drag the pin on the map.');
  }

  const payload = await res.json();
  const list = Array.isArray(payload) ? payload : [];

  const results = list
    .map((item) => {
      const lat = Number(item?.lat);
      const lng = Number(item?.lon);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
      const shortName =
        String(item?.name || '').trim() ||
        String(item?.display_name || '')
          .split(',')[0]
          .trim() ||
        'Pinned place';
      const displayName = String(item?.display_name || shortName).trim();
      return {
        id: String(item?.place_id || `${lat},${lng}`),
        name: shortName.slice(0, 200),
        displayName: displayName.slice(0, 200),
        lat: Number(lat.toFixed(6)),
        lng: Number(lng.toFixed(6)),
      };
    })
    .filter(Boolean);

  queryCache.set(cacheKey, results);
  return results;
}

