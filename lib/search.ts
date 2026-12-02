// Great-circle distances are computed before filtering, ordering and limiting.
// The SQL is supported by both PostgreSQL and the SQLite regression fixture.
export function searchLocation(url: URL) {
  if (
    !url.searchParams.get('lat')?.trim() ||
    !url.searchParams.get('lng')?.trim()
  )
    return null;
  const lat = Number(url.searchParams.get('lat'));
  const lng = Number(url.searchParams.get('lng'));
  return Number.isFinite(lat) &&
    Math.abs(lat) <= 90 &&
    Number.isFinite(lng) &&
    Math.abs(lng) <= 180
    ? { lat, lng }
    : null;
}

export function distanceQuery(
  source: string,
  latitude: string,
  longitude: string,
) {
  return `WITH origin AS (SELECT CAST(? AS DOUBLE PRECISION) AS lat, CAST(? AS DOUBLE PRECISION) AS lng), candidates AS (
    SELECT source.*, sin(radians(${latitude})) * sin(radians(origin.lat))
      + cos(radians(${latitude})) * cos(radians(origin.lat))
      * cos(radians(${longitude} - origin.lng)) AS cosine
    FROM (${source}) source CROSS JOIN origin
  ), distances AS (
    SELECT candidates.*, 6371 * acos(CASE WHEN cosine>1 THEN 1 WHEN cosine < -1 THEN -1 ELSE cosine END) AS distance
    FROM candidates
  )`;
}

export function searchOffset(url: URL) {
  const offset = Number(url.searchParams.get('offset') || 0);
  return Number.isSafeInteger(offset) && offset >= 0
    ? Math.min(offset, 1000000)
    : 0;
}
