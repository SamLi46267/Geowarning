/* EUMETNET MeteoAlarm country feeds, https://feeds.meteoalarm.org/ */
import { readFile, rename, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { providerTime as instant } from './snapshot-integrity.mjs';

const feeds = {
  AD:'andorra', AT:'austria', BE:'belgium', BA:'bosnia-herzegovina', BG:'bulgaria',
  HR:'croatia', CY:'cyprus', CZ:'czechia', DK:'denmark', EE:'estonia', FI:'finland',
  FR:'france', DE:'germany', GR:'greece', HU:'hungary', IS:'iceland', IE:'ireland',
  IL:'israel', IT:'italy', LV:'latvia', LT:'lithuania', LU:'luxembourg', MT:'malta',
  MD:'moldova', ME:'montenegro', NL:'netherlands', MK:'republic-of-north-macedonia',
  NO:'norway', PL:'poland', PT:'portugal', RO:'romania', RS:'serbia', SK:'slovakia',
  SI:'slovenia', ES:'spain', SE:'sweden', CH:'switzerland', UA:'ukraine', GB:'united-kingdom'
};
const names = new Intl.DisplayNames(['en'], {type:'region'});
const parser = fileURLToPath(new URL('meteoalarm-atom.py', import.meta.url));
const origin = 'https://meteoalarm.org/';
const stamp = n => new Date(n).toISOString();

export function parseMeteoAlarmAtom(xml, nowMs = Date.now(), code) {
  if (typeof xml !== 'string' || xml.length > 16 * 1024 * 1024) throw Error('Invalid feed size');
  // Older offline fixtures omit the namespace. Live country feeds must always declare it.
  if (!code && !xml.includes('xmlns:cap=')) {
    xml = xml.replace('<feed ', '<feed xmlns:cap="urn:oasis:names:tc:emergency:cap:1.2" ');
  }
  const feed = JSON.parse(execFileSync('python3', [parser], {
    input: xml, encoding:'utf8', timeout:10000, maxBuffer:16777216, stdio:'pipe'
  }));
  const country = code ? names.of(code) : '';
  const region = code === 'GB' ? 'UK' : code;
  const updated = instant(feed.updated);
  if (code && (!feed.id?.startsWith('tag:meteoalarm.org,') || !feed.id.endsWith(':' + region) ||
      !Number.isFinite(updated) || updated > nowMs + 300000 || nowMs - updated > 7200000)) {
    throw Error('Incorrect or stale country feed');
  }
  const messages = new Map(), replaced = new Set();
  for (const row of feed.entries) {
    if (!['Actual','Test','Exercise','System','Draft'].includes(row.status) ||
        (code && !['Public','Restricted','Private'].includes(row.scope))) throw Error('Unknown warning status or scope');
    if (row.status !== 'Actual' || (row.scope && row.scope !== 'Public')) continue;
    const key = row.identifier || (!code && row.id);
    const type = row.message_type || row.msgType || (!code && 'Alert');
    if (!key || key.length > 500 || !['Alert','Update','Cancel'].includes(type)) throw Error('Invalid CAP message');
    if (type !== 'Alert') {
      for (const ref of (row.references || '').split(/\s+/).filter(Boolean)) {
        replaced.add(ref.split(',')[1] || ref);
      }
      if (type === 'Cancel') { replaced.add(key); continue; }
    }
    const issued = row.sent || row.updated;
    const effective = row.effective || row.onset || issued;
    const expires = instant(row.expires);
    if (!Number.isFinite(expires)) throw Error('Invalid expiry');
    if (expires <= nowMs) continue;
    if (code && (!(instant(issued) <= nowMs + 300000) || !(instant(effective) < expires) ||
        !row.areaDesc || !row.event)) throw Error('Incomplete warning');
    // The same CAP warning is repeated for individual geocodes, areas and polygons.
    // Keep every area, counting the bulletin only once.
    const old = messages.get(key);
    if (old) {
      if (old.event !== row.event || old.expires !== row.expires || old.severity !== row.severity?.toLowerCase()) {
        throw Error('Conflicting CAP message');
      }
      old.areas.add(row.areaDesc);
      continue;
    }
    const severity = row.severity?.toLowerCase();
    messages.set(key, {
      id: code ? code + ':' + key : key, country, event: row.event || row.title,
      areas: new Set([row.areaDesc]), issued, effective, expires: row.expires,
      severity: ['extreme','severe','moderate','minor'].includes(severity) ? severity : 'unknown',
      urgency: row.urgency || '', certainty: row.certainty || '', issuer: row.senderName || '',
      headline: row.title || row.event, description: (row.summary || '').replace(/<[^>]+>/g,' ').slice(0,600),
      url: region ? origin + '?region=' + region : origin
    });
  }
  const alerts = [];
  for (const [key, { areas, ...alert }] of messages) {
    if (replaced.has(key)) continue;
    if (areas.size > 1) alert.headline = alert.event;
    alerts.push({ ...alert, area: Array.from(areas).join(', ') });
  }
  return { source:'MeteoAlarm', checkedAt:stamp(nowMs), updatedAt:feed.updated, alerts };
}

async function download(fetcher, slug) {
  for (let attempt = 0; ; attempt++) {
    try {
      const res = await fetcher('https://feeds.meteoalarm.org/feeds/meteoalarm-legacy-atom-' + slug, {
        headers: { 'User-Agent':'GeoWarning (https://geowarning.cn)' },
        signal: AbortSignal.timeout(15000), redirect:'error'
      });
      if (res.ok) return await res.text();
      throw Object.assign(Error('HTTP ' + res.status), { permanent:res.status < 500 });
    } catch (error) {
      if (attempt || error.permanent) throw error;
      await delay(1000);
    }
  }
}

export async function collectMeteoAlarm(fetcher = fetch, now = Date.now, previous, codes = Object.keys(feeds)) {
  const countries = [], alerts = [];
  const queue = [...codes];
  async function worker() {
    while (queue.length) {
      const code = queue.shift();
      const name = names.of(code);
      const prior = previous?.countries?.find(item => item.code === code);
      try {
        const feed = parseMeteoAlarmAtom(await download(fetcher, feeds[code]), now(), code);
        if (instant(feed.updatedAt) < instant(prior?.updatedAt)) throw Error('Older country snapshot');
        countries.push({ code, name, checkedAt:feed.checkedAt, updatedAt:feed.updatedAt, ok:true });
        alerts.push(...feed.alerts);
      } catch (error) {
        console.warn('::warning::MeteoAlarm ' + code + ': ' + error.message.split('\n')[0].slice(0,120));
        countries.push({ code, name, checkedAt:prior?.checkedAt || null, updatedAt:prior?.updatedAt || null, ok:false });
        if (prior) alerts.push(...previous.alerts.filter(row => row.country === prior.name));
      }
    }
  }
  await Promise.all(Array.from({length:4}, worker));
  if (!countries.some(c => c.ok)) throw Error('No usable MeteoAlarm feeds');
  const at = now();
  if (at <= instant(previous?.checkedAt)) throw Error('Newer MeteoAlarm snapshot already present');
  return { version:2, source:'MeteoAlarm', sourceName:'EUMETNET MeteoAlarm', sourceUrl:origin,
    checkedAt:stamp(at), countries:countries.sort((a,b) => a.name.localeCompare(b.name)),
    alerts:alerts.filter(row => instant(row.expires) > at).sort((a,b) => a.id.localeCompare(b.id)) };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dest = process.argv[2] || fileURLToPath(new URL('../public-data/europe-alerts.json', import.meta.url));
  try {
    const raw = await readFile(dest, 'utf8').catch(e => { if (e.code !== 'ENOENT') throw e; });
    const snapshot = await collectMeteoAlarm(fetch, Date.now, raw && JSON.parse(raw));
    await writeFile(dest + '.tmp', JSON.stringify(snapshot) + '\n');
    await rename(dest + '.tmp', dest);
    console.log('MeteoAlarm', snapshot.checkedAt, snapshot.countries.filter(c => c.ok).length, 'feeds,', snapshot.alerts.length, 'warnings');
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
