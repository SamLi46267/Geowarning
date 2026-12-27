import { appendFileSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const minute = 60_000;
const timing = {
  japan: { interval: 20 * minute, offset: 7 * minute, source: 'JMA' },
  europe: { interval: 30 * minute, offset: 13 * minute, source: 'MeteoAlarm' }
};

export function isRegionalDue(region, snapshot, event, now = Date.now()) {
  if (!Object.hasOwn(timing, region)) throw new Error('Unknown regional feed');
  const { interval, offset, source } = timing[region];
  const lastCheck = Date.parse(snapshot?.checkedAt);
  if (event === 'workflow_dispatch' || snapshot?.source !== source ||
      !Number.isFinite(lastCheck) || lastCheck > now) return true;
  const age = now - lastCheck;
  if (age >= interval) return true;

  // Scheduled checks use clock slots so a late check does not suppress the next
  // slot. A five-minute floor avoids double collection after a catch-up run.
  const slot = time => Math.floor((time - offset) / interval);
  return event === 'schedule' && age >= 5 * minute && slot(lastCheck) < slot(now);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const region = process.argv[2];
  if (!Object.hasOwn(timing, region)) throw new Error('Unknown regional feed');
  const snapshot = JSON.parse(readFileSync(new URL(`../public-data/${region}-alerts.json`, import.meta.url), 'utf8'));
  const event = process.env.REGIONAL_TIMER === 'true' ? 'schedule' : process.env.GITHUB_EVENT_NAME;
  const due = isRegionalDue(region, snapshot, event);
  console.log(region + (due ? ' collection due' : ' was checked recently'));
  appendFileSync(process.env.GITHUB_OUTPUT, `due=${due}\n`);
}
