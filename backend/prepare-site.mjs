import { writeAnalysisCatalogs } from './analysis-catalogs.mjs';
import { buildFeeds } from './build-feeds.mjs';
import fs from 'node:fs';
import { buildSourceHealth, writeRecentGdacs } from './source-health.mjs';
import { buildSearchIndex } from './search-index.mjs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { assertSnapshotReady, validateSnapshot } from './publish-snapshot.mjs';

export function checkSite(root, options = {}) {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const assets = [...new Set([...html.matchAll(/(?:src|href)="([^"?#]+\.(?:js|css|svg))(?:\?[^"]*)?"/g)].map(match => match[1]))].sort();
  const worker = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
  // A partial upload must not pass the release check just because its
  // entry bundle exists. The split assets are referenced by that bundle.
  const entry = assets.find(file => /^js\/app\.[a-f0-9]{8}\.js$/.test(file));
  if (entry) {
    const manifest = fs.readFileSync(path.join(root, entry), 'utf8').match(/^window\.NDRouteChunks=(.+);/);
    if (manifest) for (const { url } of Object.values(JSON.parse(manifest[1]))) {
      const hash = /^js\/route-[a-z]+\.([a-f0-9]{8})\.js$/.exec(url);
      if (!hash || shortHash(fs.readFileSync(path.join(root, url))) !== hash[1]) {
        throw Error('Invalid route asset ' + url);
      }
      assets.push(url);
    }
  }
  const digest = crypto.createHash('sha256');
  for (const asset of ['index.html', ...assets]) {
    if (path.isAbsolute(asset) || asset.includes('..') || asset.includes('://')) throw Error('Unexpected public asset');
    const content = fs.readFileSync(path.join(root, asset));
    if (asset !== 'index.html' && !worker.includes("'./" + asset + "'")) throw Error('Offline cache is missing ' + asset);
    digest.update(asset + '\0').update(content).update('\0');
  }
  const snapshot = validateSnapshot(JSON.parse(fs.readFileSync(path.join(root, 'public-data/warnings.json'), 'utf8')));
  const health = options.requireFresh === false ? { cities: Object.keys(snapshot.entries).length } : assertSnapshotReady(snapshot);
  return { version: digest.digest('hex').slice(0, 16), assets: assets.length, ...health };
}

export function minifyCss(css) {
  let out = '';
  let plain = '';
  const flushPlain = () => {
    if (!plain) return;
    out += plain
      .replace(/\s+/g, ' ')
      .replace(/\s*([{}:;,>~])\s*/g, (match, ch) => ch === ':' ? (match.startsWith(' ') ? ' :' : ':') : ch)
      .replace(/;}/g, '}');
    plain = '';
  };
  let i = 0;
  const len = css.length;
  while (i < len) {
    const ch = css[i];
    if (ch === '/' && css[i + 1] === '*') {
      plain += ' ';
      i += 2;
      while (i < len && !(css[i] === '*' && css[i + 1] === '/')) i += 1;
      i += 2;
      continue;
    }
    if (ch === '"' || ch === "'") {
      flushPlain();
      const quote = ch;
      let j = i + 1;
      while (j < len) {
        if (css[j] === '\\') { j += 2; continue; }
        if (css[j] === quote) { j += 1; break; }
        j += 1;
      }
      out += css.slice(i, j);
      i = j;
      continue;
    }
    if ((ch === 'u' || ch === 'U') && css.slice(i, i + 4).toLowerCase() === 'url(') {
      flushPlain();
      let j = i + 4;
      let quote = '';
      while (j < len) {
        const c = css[j];
        if (quote) {
          if (c === '\\') { j += 2; continue; }
          if (c === quote) quote = '';
        } else if (c === '"' || c === "'") {
          quote = c;
        } else if (c === ')') {
          j += 1;
          break;
        }
        j += 1;
      }
      out += css.slice(i, j);
      i = j;
      continue;
    }
    plain += ch;
    i += 1;
  }
  flushPlain();
  return out.replace(/;}/g, '}').trim();
}

function shortHash(content) {
  return crypto.createHash('sha256').update(content).digest('hex').slice(0, 8);
}

// Keep the source checkout's ordinary ordered script tags. Published builds
// split only independent views; shared APIs, search, rescue, the emergency
// guide and first aid stay in the offline shell. The order inside a group is
// always the one declared by index.html.
const routeGroups = {
  hero: ['globe-land', 'holo-globe'],
  globe: ['hazard-globe'],
  world: ['global'],
  maps: ['hazard-monitor', 'map-playback', 'disaster-list'],
  china: ['china-geo', 'china-holo'],
  regional: ['regional-map'],
  observations: ['monitor-observations', 'real-time-data'],
  event: ['report-view'],
  products: ['views/products'],
  outlook: ['disaster-outlook'],
  explorer: ['model-trace', 'model-lab', 'model-hazards', 'model-copy', 'model-network', 'model-guide', 'model-inspector', 'model-explorer'],
  analytics: ['archive-insights', 'history-plots', 'history-geography', 'database-history']
};

function splitScripts(root, files) {
  const assigned = new Map();
  const chunks = {};
  const combine = parts => parts.map(file => fs.readFileSync(path.join(root, file), 'utf8')).join('\n;\n');
  for (const [group, names] of Object.entries(routeGroups)) {
    for (const name of names) assigned.set('js/' + name + '.js', group);
    const parts = files.filter(file => assigned.get(file) === group);
    if (!parts.length) continue;
    const content = combine(parts) + '\n;window.NDRouteChunks.' + group + '.ready = true;\n';
    const url = 'js/route-' + group + '.' + shortHash(content) + '.js';
    fs.writeFileSync(path.join(root, url), content);
    chunks[group] = { url };
  }
  // Embed the allowlist so a deep link starts its view without another
  // manifest round trip. Any changed chunk also revises the shell hash.
  const core = 'window.NDRouteChunks=' + JSON.stringify(chunks) + ';\n' +
    combine(files.filter(file => !assigned.has(file)));
  return {core, routes: Object.values(chunks).map(entry => entry.url)};
}

export function bundleSite(root) {
  const indexPath = path.join(root, 'index.html');
  const workerPath = path.join(root, 'sw.js');
  let html = fs.readFileSync(indexPath, 'utf8');
  let worker = fs.readFileSync(workerPath, 'utf8');

  const cssRegex = /<link\s+rel="stylesheet"\s+href="(css\/[^"?]+)(?:\?[^"]*)?"\s*>/g;
  const cssMatches = [...html.matchAll(cssRegex)];
  const cssFiles = cssMatches.map(m => m[1]);
  const cssCombined = cssFiles.map(file => fs.readFileSync(path.join(root, file), 'utf8')).join('\n');
  const cssMinified = minifyCss(cssCombined);
  const cssBundle = 'css/app.' + shortHash(cssMinified) + '.css';
  fs.writeFileSync(path.join(root, cssBundle), cssMinified);

  const headEnd = html.indexOf('</head>');
  const themeMatch = headEnd !== -1 ? html.slice(0, headEnd).match(/<script\s+src="(js\/theme-init\.js)(?:\?[^"]*)?"([^>]*)><\/script>/) : null;
  if (!themeMatch) throw Error('Missing js/theme-init.js in <head>');
  const themeContent = fs.readFileSync(path.join(root, themeMatch[1]));
  const themeBundle = 'js/theme-init.' + shortHash(themeContent) + '.js';
  fs.writeFileSync(path.join(root, themeBundle), themeContent);

  const bodyStart = html.indexOf('<body');
  const bodySlice = bodyStart !== -1 ? html.slice(bodyStart) : html;
  const scriptRegex = /<script\s+src="(js\/[^"?]+)(?:\?[^"]*)?"[^>]*><\/script>/g;
  const scriptMatches = [...bodySlice.matchAll(scriptRegex)].filter(m => m[1] !== 'js/theme-init.js');
  const jsFiles = scriptMatches.map(m => m[1]);
  const {core: jsCombined, routes} = splitScripts(root, jsFiles);
  const jsBundle = 'js/app.' + shortHash(jsCombined) + '.js';
  fs.writeFileSync(path.join(root, jsBundle), jsCombined);

  let cssIndex = 0;
  html = html.replace(cssRegex, () => (cssIndex++ === 0 ? '<link rel="stylesheet" href="' + cssBundle + '">' : ''));
  // Expose the fingerprinted entry and CSS to the preload scanner before
  // the synchronous theme check. These exact URLs are also used below.
  const hints = '<link rel="preload" as="style" href="' + cssBundle + '">' +
    '\n  <link rel="preload" as="script" href="' + jsBundle + '" fetchpriority="high">';
  html = html.replace(themeMatch[0], hints + '\n  <script src="' + themeBundle + '"></script>');

  const updatedBodyStart = html.indexOf('<body');
  let headPart = updatedBodyStart !== -1 ? html.slice(0, updatedBodyStart) : '';
  let bodyPart = updatedBodyStart !== -1 ? html.slice(updatedBodyStart) : html;
  let jsIndex = 0;
  bodyPart = bodyPart.replace(scriptRegex, (match, src) => {
    if (src === 'js/theme-init.js') return match;
    return jsIndex++ === 0 ? '<script src="' + jsBundle + '" defer></script>' : '';
  });
  html = headPart + bodyPart;
  // Clean up blank lines left behind by removed tags.
  html = html.replace(/^[ \t]*\r?\n(?=[ \t]*\r?\n)/gm, '');
  fs.writeFileSync(indexPath, html);

  const bundledSet = new Set([
    ...cssFiles.map(f => './' + f),
    ...jsFiles.map(f => './' + f),
    './js/theme-init.js'
  ]);
  worker = worker.replace(/const CORE_ASSETS = \[([\s\S]*?)\];/, (full, inner) => {
    const entries = [...inner.matchAll(/'([^']+)'/g)].map(m => m[1]);
    const kept = entries.filter(entry => !bundledSet.has(entry));
    for (const next of ['./' + cssBundle, './' + themeBundle, './' + jsBundle]) {
      if (!kept.includes(next)) kept.push(next);
    }
    return 'const CORE_ASSETS = [\n  ' + kept.map(item => "'" + item + "'").join(', ') + '\n];';
  });
  worker = worker.replace('const LAZY_ASSETS = [', 'const LAZY_ASSETS = [\n  ' +
    routes.map(file => "'./" + file + "'").join(', ') + ',');
  fs.writeFileSync(workerPath, worker);

  return { cssBundle, jsBundle, themeBundle, routes, cssCount: cssFiles.length, jsCount: jsFiles.length };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = process.argv[2] ? path.resolve(process.argv[2]) : path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const requireFresh = process.env.ALLOW_STALE_DATA !== '1';
  checkSite(root, { requireFresh });
  const bundled = bundleSite(root);
  console.log('Bundles built:', JSON.stringify(bundled));
  const health = checkSite(root, { requireFresh });
  const workerPath = path.join(root, 'sw.js');
  fs.writeFileSync(workerPath, fs.readFileSync(workerPath, 'utf8').replace(/const CACHE = 'ndw-shell-[^']+';/, "const CACHE = 'ndw-shell-" + health.version + "';"));
  const search = buildSearchIndex(root);
  const history = search.documents.filter(doc => /history/i.test(doc.category));
  const primary = search.documents.filter(doc => !/history/i.test(doc.category));
  fs.writeFileSync(path.join(root, 'public-data/search-index-history.json'), JSON.stringify({ documents: history }));
  fs.writeFileSync(path.join(root, 'public-data/search-index.json'), JSON.stringify({ version: 1, documents: primary, shards: ['public-data/search-index-history.json'] }));
  const folder = path.join(root, 'public-data');
  fs.writeFileSync(path.join(folder, 'source-health.json'), JSON.stringify(buildSourceHealth(folder)));
  writeRecentGdacs(folder);
  writeAnalysisCatalogs(folder);
  const feeds = buildFeeds(root);
  console.log('Feeds built:', JSON.stringify(feeds));
  console.log('Search documents:', search.documents.length);
  console.log('Site ready:', JSON.stringify(health));
}
