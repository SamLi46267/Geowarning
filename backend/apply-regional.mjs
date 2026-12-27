import { copyFileSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { providerTime } from './snapshot-integrity.mjs';

function check(ok) {
  if (!ok) throw Error('Incomplete or inconsistent regional snapshot');
}

function unique(rows, field) {
  check(Array.isArray(rows) && rows.every(row => typeof row?.[field] === 'string' && row[field].trim()));
  const values = new Set(rows.map(row => row[field]));
  check(values.size === rows.length);
  return values;
}

// Collection is serialized per provider. Re-check freshness on every push
// attempt, including any retained country records in a partial result.
export function newerRegion(region, next, previous, now = Date.now()) {
  const source = { europe: 'MeteoAlarm', japan: 'JMA' }[region];
  check(source && next?.source === source && next.version === 2 && previous?.source === source);
  const checked = providerTime(next.checkedAt);
  check(checked <= now + 300000);
  if (previous.checkedAt != null) {
    const current = providerTime(previous.checkedAt);
    check(Number.isFinite(current));
    if (checked <= current) return false;
  }
  check(now - checked < 1800000);
  unique(next.alerts, 'id');
  if (region === 'japan') {
    unique(next.reports, 'id');
    if (next.coverage?.weather) {
      const issued = providerTime(next.weatherAsOf);
      check(issued <= checked && checked - issued <= 7200000);
      check(!previous.weatherAsOf || issued >= providerTime(previous.weatherAsOf));
      check(unique(next.prefectures, 'code').size === 47);
      const places = unique(next.prefectures, 'name');
      check(next.alerts.every(a => a.kind !== 'weather' || places.has(a.prefecture)));
    } else {
      check(!next.alerts.some(a => a.kind === 'weather'));
    }
    const flags = ['weather', 'tsunami', 'quake'].map(key => next.coverage?.[key]);
    check(flags.every(flag => typeof flag === 'boolean') && flags.some(Boolean));
  } else {
    const names = unique(next.countries, 'name');
    const codes = unique(next.countries, 'code');
    check(!previous.countries || previous.countries.every(c => codes.has(c.code)));
    check(next.countries.some(c => c.ok) && next.alerts.every(row => names.has(row.country)));
    const prior = new Map(previous.countries?.map(c => [c.code, c]));
    for (const country of next.countries) {
      const last = prior.get(country.code);
      check(typeof country.ok === 'boolean');
      if (country.ok || country.checkedAt != null || last?.checkedAt) {
        const at = providerTime(country.checkedAt);
        check(at <= checked && (!last?.checkedAt || at >= providerTime(last.checkedAt)));
      }
      const published = providerTime(country.updatedAt);
      if (country.ok) check(published <= checked + 300000);
      if (last?.updatedAt) check(published >= providerTime(last.updatedAt));
    }
  }
  return true;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [, , region, src, dest] = process.argv;
  const load = file => JSON.parse(readFileSync(file, 'utf8'));
  if (newerRegion(region, load(src), load(dest))) copyFileSync(src, dest);
}
