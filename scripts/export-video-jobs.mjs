// Export image-to-video jobs (Kaggle/HunyuanVideo-1.5 or Wan 2.2) for cars
// that already have a verified, locally stored hero photo. See
// MEDIA_PIPELINE.md. No hosted inference is used and nothing is generated
// locally — jobs are JSON manifests for the notebook dataset.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { ROOT, parseArgs, loadManifest } from './media-utils.mjs';

const args = parseArgs(process.argv.slice(2));
const country = (process.env.PCY_COUNTRY_CODE || '').toUpperCase();
const LICENSE_EXCLUDED = ['EU', 'GB', 'UK', 'KR'];
if (country && LICENSE_EXCLUDED.includes(country)) {
  console.log(`PCY_COUNTRY_CODE=${country}: HunyuanVideo 1.5 Tencent Community License excludes this region; use Wan 2.2 TI2V-5B (Apache-2.0) instead.`);
}

const sandbox = { window: {}, console };
sandbox.window = sandbox;
vm.createContext(sandbox);
for (const f of ['germany', 'usa', 'japan', 'china', 'europe', 'south-korea', 'india', 'australia', 'africa', 'south-america', 'eurasia', 'middle-east-sea']) {
  vm.runInContext(fs.readFileSync(path.join(ROOT, `src/data/cars/${f}.js`), 'utf8'), sandbox);
}
vm.runInContext(fs.readFileSync(path.join(ROOT, 'src/data/cars/index.js'), 'utf8'), sandbox);
const Fleet = sandbox.window.NyumbaFleet;
const manifest = loadManifest();

const model = args.get('model', 'hunyuanvideo-1.5');
let vehicles = Fleet.vehicles.slice();
if (args.flagshipsOnly) {
  const flags = new Set(Fleet.regions.map((r) => r.flagship));
  vehicles = vehicles.filter((v) => flags.has(v.slug));
}
if (args.get('region')) vehicles = vehicles.filter((v) => v.region === args.get('region'));
if (args.get('slug')) vehicles = vehicles.filter((v) => v.slug === args.get('slug'));

// Only cars with a verified *local* hero photo qualify (downloaded assets
// are stored under data/media-cache or media/; hotlinks do not qualify).
const jobs = [];
for (const v of vehicles) {
  const entry = (manifest.vehicles || {})[v.slug];
  const hero = entry && entry.heroImage;
  if (!hero || /^https?:\/\//.test(hero)) continue;
  const abs = path.join(ROOT, hero);
  if (!fs.existsSync(abs)) continue;
  for (const condition of (v.scenes || ['city']).slice(0, 3)) {
    jobs.push({
      slug: v.slug, region: v.region, make: v.make, model: v.model, yearLabel: v.yearLabel,
      condition, image: hero.split(path.sep).join('/'),
      prompt: `${v.make} ${v.model} driving through ${condition.replace(/_/g, ' ')}, locked-off tracking shot, photorealistic`,
      generator: model, licenseNote: model.includes('wan')
        ? 'Wan 2.2 TI2V-5B (Apache-2.0)'
        : 'HunyuanVideo 1.5 (Tencent Community License; excludes EU/UK/South Korea)'
    });
  }
}

const outDir = path.join(ROOT, 'data', 'video-jobs');
fs.mkdirSync(outDir, { recursive: true });
const outFile = path.join(outDir, 'jobs.json');
fs.writeFileSync(outFile, JSON.stringify({ exportedAt: new Date().toISOString(), model, jobs }, null, 2) + '\n');
console.log(`Exported ${jobs.length} job(s) for ${new Set(jobs.map((j) => j.slug)).size} vehicle(s) -> data/video-jobs/jobs.json`);
if (!jobs.length) console.log('No verified local hero photos found yet — run npm run media:images first. Nothing to generate.');
