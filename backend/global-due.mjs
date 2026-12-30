import { appendFileSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export function needsRecovery(health, now = Date.now()) {
  const elapsed = now - health?.attemptedAt;
  if (elapsed >= 0 && elapsed < 10 * 60000) return false;
  return ['quake', 'gdacs', 'nws'].some(key => {
    const age = now - Date.parse(health?.checks?.[key]);
    return !Number.isFinite(age) || age < -300000 || age >= 10 * 60000;
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  let health;
  try {
    health = JSON.parse(readFileSync(new URL('../public-data/collection-health.json', import.meta.url), 'utf8'));
  } catch (error) {
    if (error.code !== 'ENOENT' && !(error instanceof SyntaxError)) throw error;
  }
  appendFileSync(process.env.GITHUB_OUTPUT, 'due=' + needsRecovery(health) + '\n');
}
