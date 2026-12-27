// Import generated clips (generated-videos.zip from the Kaggle notebook).
// Validates model-provenance.json, paths, and registry matches before any
// clip enters the manifest. See MEDIA_PIPELINE.md.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { ROOT, parseArgs, loadManifest, saveManifest, cacheFile } from './media-utils.mjs';

const args = parseArgs(process.argv.slice(2));
const input = args.get('input', 'generated-videos.zip');
const absInput = path.isAbsolute(input) ? input : path.join(process.cwd(), input);
if (!fs.existsSync(absInput)) {
  console.error(`Input not found: ${absInput}\nDownload generated-videos.zip from the notebook output and pass --input=<path>.`);
  process.exit(1);
}

const workDir = path.join(ROOT, 'data', 'generated-import');
fs.mkdirSync(workDir, { recursive: true });
try {
  execFileSync('unzip', ['-o', '-q', absInput, '-d', workDir], { stdio: 'inherit' });
} catch {
  console.error('Could not unzip with the system `unzip` command. Install unzip or extract the archive into data/generated-import/ and re-run.');
  process.exit(1);
}

const provenancePath = path.join(workDir, 'model-provenance.json');
if (!fs.existsSync(provenancePath)) {
  console.error('generated-videos.zip must include model-provenance.json (model + license). Refusing to import undocumented clips.');
  process.exit(1);
}
let provenance;
try { provenance = JSON.parse(fs.readFileSync(provenancePath, 'utf8')); }
catch (err) { console.error(`model-provenance.json is invalid JSON: ${err.message}`); process.exit(1); }
const model = provenance.model || 'unknown';
const license = provenance.license || '';
if (!license) { console.error('model-provenance.json has no license field. Refusing to import.'); process.exit(1); }

// Registry entries: [{ slug|region+model, condition, file }]
const entries = Array.isArray(provenance.clips) ? provenance.clips
  : Array.isArray(provenance.videos) ? provenance.videos : [];
if (!entries.length) { console.error('model-provenance.json lists no clips. Nothing imported.'); process.exit(1); }

const manifest = loadManifest();
let imported = 0, skipped = 0;
for (const clip of entries) {
  const slug = clip.slug || clip.vehicleSlug;
  const condition = clip.condition || clip.scene || 'city';
  const file = clip.file || clip.path;
  if (!slug || !file) { console.log(`  skip (missing slug/file): ${JSON.stringify(clip)}`); skipped++; continue; }
  const src = path.join(workDir, file);
  if (!src.startsWith(workDir) || !fs.existsSync(src)) { console.log(`  skip ${slug}/${condition}: file not in archive`); skipped++; continue; }
  if (!/\.(mp4|webm|mov)$/i.test(src)) { console.log(`  skip ${slug}/${condition}: unsupported container`); skipped++; continue; }
  const dest = cacheFile(`${slug}-${condition}`, path.extname(src).slice(1) || 'mp4');
  fs.copyFileSync(src, dest);
  const rel = path.relative(ROOT, dest).split(path.sep).join('/');
  const current = manifest.vehicles[slug] || { angles: {}, videos: {}, heroImage: null, thumbImage: null, model3dUrl: null, license: null, credit: null, source: null };
  current.videos = current.videos || {};
  current.videos[condition] = rel;
  manifest.vehicles[slug] = current;
  imported++;
  console.log(`  ${slug} (${condition}): imported -> ${rel} [${model} · ${license}]`);
}
if (imported) saveManifest(manifest);
console.log(`Done: ${imported} imported, ${skipped} skipped. Model: ${model}, license: ${license}.`);
