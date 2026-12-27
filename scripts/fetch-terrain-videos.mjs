// Fetch verified terrain videos (Pixabay / Coverr, keys from env only).
// Missing clips keep the procedural Canvas fallback. See MEDIA_PIPELINE.md.
import path from 'node:path';
import { ROOT, parseArgs, loadManifest, saveManifest, validateEntry, fetchJson, downloadTo, cacheFile, readCache, writeCache } from './media-utils.mjs';

const args = parseArgs(process.argv.slice(2));
const CONDITIONS = ['city', 'suburban', 'countryside', 'offroad', 'highway', 'coastal', 'mountain_pass', 'industrial_yard', 'wet_rain', 'desert_dunes', 'track'];
const wanted = args.get('conditions') ? args.get('conditions').split(',').map((s) => s.trim()) : CONDITIONS.slice(0, 4);
const pixabayKey = process.env.PIXABAY_API_KEY || '';
const coverrKey = process.env.COVERR_API_KEY || '';

console.log(`Terrain videos: conditions=${wanted.join(',')}, pixabay=${pixabayKey ? 'configured' : 'skipped'}, coverr=${coverrKey ? 'configured' : 'skipped'}, dryRun=${args.dryRun}`);
if (!pixabayKey && !coverrKey) {
  console.log('No video provider keys configured (PIXABAY_API_KEY / COVERR_API_KEY). Procedural day/night scenes remain in use; no URLs were fabricated.');
  process.exit(0);
}

const manifest = loadManifest();
const usedUrls = new Set();
Object.values(manifest.terrain).forEach((e) => { if (e && e.url) usedUrls.add(e.url); });
let accepted = 0, skipped = 0;

function isLandscape42x(w, h) { return w >= 854 && h >= 400 && w / h >= 1.7; }

async function pixabayVideo(condition) {
  const cacheKey = `pixabay-video-${condition}`;
  let data = readCache(cacheKey);
  if (!data) {
    const url = `https://pixabay.com/api/videos/?key=${pixabayKey}&q=${encodeURIComponent(condition.replace(/_/g, ' '))}&per_page=10`;
    data = await fetchJson(url);
    writeCache(cacheKey, data);
  }
  for (const hit of data.hits || []) {
    const file = hit.videos && (hit.videos.large || hit.videos.medium);
    if (!file || !file.url || usedUrls.has(file.url)) continue;
    if (!isLandscape42x(file.width || hit.videos.large?.width || 1280, file.height || 720)) continue;
    return { url: file.url, source: hit.pageURL, license: 'Pixabay License', credit: hit.user || 'Pixabay contributor' };
  }
  return null;
}

async function coverrVideo(condition) {
  const cacheKey = `coverr-video-${condition}`;
  let data = readCache(cacheKey);
  if (!data) {
    const url = `https://storage.coverr.co/videos?query=${encodeURIComponent(condition.replace(/_/g, ' '))}&page=1`;
    data = await fetchJson(url, { headers: { Authorization: `Bearer ${coverrKey}` } });
    writeCache(cacheKey, data);
  }
  const hits = data.hits || data.videos || (Array.isArray(data) ? data : []);
  for (const hit of hits) {
    if (hit.is_premium || hit.premium) continue;
    const url = hit.url || (hit.urls && hit.urls.download) || (hit.video && hit.video.url);
    if (!url || usedUrls.has(url)) continue;
    if (hit.width && hit.height && !isLandscape42x(hit.width, hit.height)) continue;
    return {
      url,
      source: hit.page_url || hit.source || url,
      license: 'Coverr License',
      credit: (hit.author && (hit.author.name || hit.author.username)) || 'Coverr contributor'
    };
  }
  return null;
}

const searchers = [];
if (pixabayKey) searchers.push(['pixabay', pixabayVideo]);
if (coverrKey) searchers.push(['coverr', coverrVideo]);

for (const condition of wanted.slice(0, args.limit === Infinity ? wanted.length : args.limit)) {
  for (const tod of ['day', 'night']) {
    const key = `${condition}:${tod}`;
    if (manifest.terrain[key]) { skipped++; continue; }
    let found = null, provider = null;
    for (const [name, search] of searchers) {
      try { found = await search(condition); } catch (err) { console.log(`  ${key}: ${name} unavailable (${err.message})`); }
      if (found) { provider = name; break; }
    }
    if (!found) { console.log(`  ${key}: no eligible clip`); skipped++; continue; }
    const problems = validateEntry(found, key);
    if (problems.length) { console.log(`  ${key}: rejected — ${problems.join('; ')}`); skipped++; continue; }
    let storedUrl = found.url;
    if (!args.dryRun) {
      const target = cacheFile(`terrain-${condition}-${tod}`, 'mp4');
      await downloadTo(target, found.url);
      storedUrl = path.relative(ROOT, target).split(path.sep).join('/');
    }
    manifest.terrain[key] = { url: storedUrl, source: found.source, license: found.license, credit: found.credit, provider };
    usedUrls.add(found.url);
    accepted++;
    console.log(`  ${key}: ${provider} clip accepted (${found.license})`);
  }
}

if (!args.dryRun && accepted) saveManifest(manifest);
console.log(`Done: ${accepted} accepted, ${skipped} skipped.`);
