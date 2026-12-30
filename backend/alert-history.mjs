import { createHash } from 'node:crypto';
import gdacs from '../js/gdacs-status.js';

// One episode may be repeated by SEARCH, RSS and the rolling archive in
// different orders. Keep the most recent provider revision in each episode.
export function retainGdacsReport(reports, feature, replaceTie = false) {
  const p = feature?.properties;
  if (!p?.eventtype || !p.eventid || p.eventid === '0') return false;
  const key = [p.eventtype, p.eventid, p.episodeid].join(':');
  const previous = reports.get(key);
  const diff = previous && gdacs.reportTime(p) - gdacs.reportTime(previous.properties);
  if (!previous || gdacs.correctsLegacyRevision(previous.properties, p) ||
      (!gdacs.correctsLegacyRevision(p, previous.properties) && (diff > 0 || (diff === 0 && replaceTie)))) {
    reports.set(key, feature);
  }
  return true;
}

// Preserve every observed warning revision, including before an empty refresh.
export function archiveWarnings(archive = {}, entries = {}) {
  const result = { ...archive };
  for (const [route, entry] of Object.entries(entries)) {
    for (const alert of entry.data?.alerts || entry.data || []) {
      const identity = alert.AlertID ?? alert.alertId ?? alert.id ?? '';
      const digest = createHash('sha256').update(JSON.stringify(alert)).digest('hex').slice(0, 20);
      const key = route + ':' + identity + ':' + digest;
      const previous = result[key];
      result[key] = { route, alert, firstSeen: Math.min(previous?.firstSeen ?? entry.checkedAt, entry.checkedAt),
        lastSeen: Math.max(previous?.lastSeen || 0, entry.checkedAt) };
    }
  }
  return result;
}

export function mergeQuakeRows(existing, incoming) {
  const identified = new Map();
  const legacy = new Map();
  const identifiedLocations = new Set();
  for (const row of [...existing, ...incoming]) {
    const location = [row[0], Number(row[1]).toFixed(3), Number(row[2]).toFixed(3)].join(':');
    if (row[7]) {
      identified.set(row[7], row);
      identifiedLocations.add(location);
      legacy.delete(location);
    } else if (!identifiedLocations.has(location)) {
      legacy.set(location, row);
    }
  }
  return [...identified.values(), ...legacy.values()].sort((a, b) => b[0] - a[0]);
}
