import { readFileSync } from 'node:fs';
import { createContext, runInContext } from 'node:vm';

const modules = {};
const context = createContext({ window: { __modules: modules }, URL, __require: name => modules[name] });
for (const name of ['cities', 'districts', 'reliability']) {
  runInContext(readFileSync(new URL('../js/' + name + '.js', import.meta.url), 'utf8'), context);
}

export const cities = Array.from(modules.districts.allCityGeo(), city => ({
  ...city, key: modules.cities.getLocationKey(city.name)
})).filter(city => city.key);
export const { warningTime } = modules.reliability;

export function cityWarnings(city, entry, now) {
  if (!modules.api) {
    for (const name of ['config', 'data', 'i18n', 'api']) {
      runInContext(readFileSync(new URL('../js/' + name + '.js', import.meta.url), 'utf8'), context);
    }
  }
  if (modules.reliability.freshness(entry?.checkedAt, now) !== 'available' ||
      !Array.isArray(entry.data?.alerts ?? entry.data)) return null;
  const alerts = modules.api.normalizedNotices(entry.data, city, entry.checkedAt);
  return modules.api.activeCityWarnings(alerts, entry.checkedAt, now);
}
