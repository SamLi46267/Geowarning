// Shared by the scheduled collector, the individual jobs and the status
// builder. Never promote a partial response by replacing its provider clock.
import bulletins from '../js/live-bulletins.js';
import { isDeepStrictEqual } from 'node:util';

const skew = 5 * 60000;
const id = value => typeof value === 'string' && value.trim().length > 0;
export function providerTime(value) {
  // The RSS channel uses RFC 822, NWS and USGS use zoned ISO strings.
  if (typeof value !== 'string' || !/(?:Z|GMT|UTC|[+-]\d\d:?\d\d)$/i.test(value) ||
      !/\d\d:\d\d/.test(value)) return NaN;
  // Date.parse normalizes e.g. February 30 to a different calendar day.
  const date = value.match(/^(\d{4})-(\d\d)-(\d\d)/);
  if (date && new Date(Date.UTC(+date[1], +date[2] - 1, +date[3])).toISOString().slice(0, 10) !== date[0]) return NaN;
  const ms = Date.parse(value);
  return ms > 0 ? ms : NaN;
}

export function checkQuakes(payload, at, previous) {
  const rows = payload?.earthquakes;
  const generated = providerTime(payload?.generatedAt);
  const unrated = payload?.summary?.withoutMagnitude ?? 0;
  const seen = new Set();
  const revisions = new Map((previous?.earthquakes || []).map(q => [q.id, providerTime(q.updated)]));
  if (!Number.isSafeInteger(at) || at <= 0 || !Number.isFinite(generated) || generated > at + skew ||
      at - generated >= 3600000 || payload.source !== 'USGS' || payload.period !== 'day' ||
      !Array.isArray(rows) || !rows.length || rows.length !== payload.summary?.count ||
      !Number.isSafeInteger(unrated) || unrated < 0 ||
      rows.length + unrated !== payload.summary.total) throw Error('Incomplete or stale USGS snapshot');
  for (const row of rows) {
    if (!id(row?.id) || seen.has(row.id.trim()) || !Number.isFinite(row.magnitude) ||
        !Number.isFinite(row.longitude) || Math.abs(row.longitude) > 180 ||
        !Number.isFinite(row.latitude) || Math.abs(row.latitude) > 90 ||
        !Number.isSafeInteger(row.timestamp) || row.timestamp < generated - 86400000 - skew ||
        row.timestamp > Math.min(at, generated) + skew) throw Error('Invalid or duplicate USGS event');
    seen.add(row.id.trim());
    const updated = providerTime(row.updated);
    if ((row.updated && !(updated <= at + skew)) ||
        (Number.isFinite(revisions.get(row.id)) && !(updated >= revisions.get(row.id)))) {
      throw Error('Older or invalid USGS event revision');
    }
  }
}

export function checkNws(payload, at, { observation = false } = {}) {
  const updated = providerTime(payload?.updated);
  // Older archived nonempty snapshots predate the provider timestamp field.
  // Only the archive reader can accept those, never a live collector.
  const legacy = observation && !Object.hasOwn(payload, 'updated') && payload.features?.length;
  if (!Number.isSafeInteger(at) || at <= 0 || (!legacy &&
      (!Number.isFinite(updated) || updated > at + skew || at - updated >= 1800000))) {
    throw Error('Invalid or overdue NWS feed timestamp');
  }
  if (payload.pagination != null && (typeof payload.pagination !== 'object' ||
      Array.isArray(payload.pagination) || payload.pagination.next != null)) throw Error('Incomplete NWS pagination');
  const feed = bulletins.readFeed(payload, at);
  const seen = new Map();
  for (const feature of payload.features) {
    const p = feature.properties;
    // A duplicate across pages can conceal an omitted message even when the
    // total matches. Distinct provider revisions have distinct CAP identifiers.
    if (!id(p.id) || !['Actual','Test','Exercise','System','Draft'].includes(p.status)) {
      throw Error('Invalid NWS alert');
    }
    if (seen.has(p.id.trim())) {
      if (observation && isDeepStrictEqual(seen.get(p.id.trim()), p)) continue;
      throw Error('Invalid or duplicate NWS alert');
    }
    seen.set(p.id.trim(), p);
    if (p.status !== 'Actual') continue;
    if (!['Alert','Update','Cancel'].includes(p.messageType) || !(providerTime(p.sent) <= at + skew) ||
        (p.messageType !== 'Cancel' && !(providerTime(p.effective) < providerTime(p.expires)))) {
      throw Error('Invalid NWS bulletin state or validity period');
    }
  }
  return feed;
}
