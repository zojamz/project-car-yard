#!/usr/bin/env node
// Resumable batch queue, retry, mastering, and validation pipeline for
// 8-view illustrative vehicle photo sets (326 fleet vehicles x 8 views).
//
// Default mode is STRICT SUPPLEMENT: writes only to
//   media/cars/<slug>/illustrative/
// and tracks progress in data/media-image-queue.json.
// Never modifies data/media-manifest.json, src/lib/media-manifest.js, or
// existing licensed hero/front/rear/ext-rear photos.
//
// Usage:
//   node scripts/generate-illustrative-sets.mjs init
//   node scripts/generate-illustrative-sets.mjs status
//   node scripts/generate-illustrative-sets.mjs run --wave-size=5 --provider=dry-run
//   node scripts/generate-illustrative-sets.mjs run --slug=porsche-911-carrera-992 --provider=dry-run
//   node scripts/generate-illustrative-sets.mjs run --wave-size=5 --provider=command --cmd="python my_gen.py"
//   node scripts/generate-illustrative-sets.mjs run --wave-size=5 --provider=gemini   (uses GEMINI_API_KEY env)
//   node scripts/generate-illustrative-sets.mjs validate [--slug=porsche-911-carrera-992]
//   node scripts/generate-illustrative-sets.mjs report
//
// Environment variables (never logged or written to disk):
//   GEMINI_API_KEY       - optional API key for --provider=gemini
//   GEMINI_IMAGE_MODEL   - optional model name (default: imagen-3.0-generate-002)
//   IMAGE_GEN_CMD        - optional command string for --provider=command

import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import sharp from 'sharp';
import { ROOT, DATA_DIR, parseArgs } from './media-utils.mjs';

const QUEUE_PATH = path.join(DATA_DIR, 'media-image-queue.json');
const REGION_FILES = [
  'germany', 'usa', 'japan', 'china', 'europe', 'south-korea',
  'india', 'australia', 'africa', 'south-america', 'eurasia', 'middle-east-sea'
];

export const VIEWS = [
  { key: '01-hero', angle: 'Front three-quarter view (25–30° from front-left), hero/thumbnail' },
  { key: '02-front', angle: 'Straight-on symmetrical front view' },
  { key: '03-left_side', angle: 'Straight-on perpendicular left side profile (facing left)' },
  { key: '04-right_side', angle: 'Straight-on perpendicular right side profile (facing right)' },
  { key: '05-rear', angle: 'Straight-on symmetrical rear view' },
  { key: '06-dashboard', angle: 'Interior dashboard view from behind front seats, driver + co-driver, RIGHT-HAND DRIVE (steering wheel on right)' },
  { key: '07-trunk', angle: 'Open boot/cargo bay (frunk if rear-engined), clean and empty' },
  { key: '08-engine', angle: 'Open bonnet/engine decklid showing clean engine bay, no tools/hands' }
];

const DERIVATIVES = [
  { suffix: '', width: 1600, height: 1200, quality: 84 },
  { suffix: '-960x720', width: 960, height: 720, quality: 82 },
  { suffix: '-480x360', width: 480, height: 360, quality: 80 }
];

const MAX_MASTER_BYTES = 1.5 * 1024 * 1024;
const MIN_IMAGE_BYTES = 1024;
const EXPECTED_ASPECT = 4 / 3;
const ASPECT_TOLERANCE = 0.015;

// --- Fleet loader (same VM path as tools/verify-fleet.js) ---
function loadFleet() {
  const sandbox = { window: {}, console };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  for (const r of REGION_FILES) {
    vm.runInContext(fs.readFileSync(path.join(ROOT, `src/data/cars/${r}.js`), 'utf8'), sandbox, { filename: `src/data/cars/${r}.js` });
  }
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'src/data/cars/index.js'), 'utf8'), sandbox, { filename: 'src/data/cars/index.js' });
  const fleet = sandbox.window.NyumbaFleet;
  if (!fleet || !Array.isArray(fleet.vehicles)) {
    throw new Error('Failed to load NyumbaFleet.vehicles from src/data/cars/');
  }
  return fleet;
}

// --- Atomic JSON I/O ---
function atomicWriteJson(filePath, data) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tmp = `${filePath}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2) + '\n', 'utf8');
  fs.renameSync(tmp, filePath);
}

function loadQueue() {
  if (!fs.existsSync(QUEUE_PATH)) return null;
  return JSON.parse(fs.readFileSync(QUEUE_PATH, 'utf8'));
}

function saveQueue(queue) {
  queue.updatedAt = new Date().toISOString();
  atomicWriteJson(QUEUE_PATH, queue);
}

// --- Helpers ---
function illustrativeDir(slug) {
  return path.join(ROOT, 'media', 'cars', slug, 'illustrative');
}

function relPosix(absPath) {
  return path.relative(ROOT, absPath).split(path.sep).join('/');
}

function buildAssumptions(vehicle) {
  const notes = [];
  if (!vehicle.trim && !/\b(GT|RS|M\d|AMG|GR|Type R|Turbo|Pro|Premium|Sport|Limited|Luxury|Base)\b/i.test(vehicle.model || '')) {
    notes.push('trim assumed: base');
  }
  notes.push('wheels/interior assumed from reference or standard base spec');
  if (vehicle.factoryColorHex) {
    notes.push(`colour hex: ${vehicle.factoryColorHex}`);
  }
  notes.push('disclosure: Illustrative image (UI/alt label, not baked in)');
  return notes;
}

function buildPrompt(vehicle, view, hasReference) {
  const specParts = [
    vehicle.yearLabel,
    vehicle.make,
    vehicle.model,
    vehicle.specs && vehicle.specs.engine,
    vehicle.specs && vehicle.specs.transmission
  ].filter(Boolean).join(', ');
  const colour = vehicle.factoryColorHex ? `paint ${vehicle.factoryColorHex}` : 'standard factory paint';
  const refLine = hasReference
    ? 'Use the attached 01-hero image as the EXACT same physical vehicle. Do not change body, trim, colour, wheels, badges, or interior.'
    : 'Establish the canonical hero appearance for this vehicle so views 02-08 can match it identically.';

  const styleByView = {
    '01-hero': 'Style: full-bleed photorealistic editorial automotive photograph, crisp natural lighting or seamless dark neutral charcoal studio (#3B3D42) with soft overhead key light and realistic contact shadow (inspired by New folder/tp2 (2, 12) and tp2 (1, 3)). Camera height ~1.25-1.4 m, 8-10% even margin.',
    '02-front': 'Style: full-bleed photorealistic automotive photograph on a seamless dark charcoal grey cyclorama studio (#3B3D42), soft even overhead studio lighting, natural contact shadow, symmetrical eye-level framing.',
    '03-left_side': 'Style: full-bleed photorealistic automotive side-profile photograph on a seamless dark charcoal grey studio backdrop (#3B3D42) with soft subtle floor reflection and contact shadow (matching New folder/tp2 (2) and tp2 (12)).',
    '04-right_side': 'Style: full-bleed photorealistic automotive side-profile photograph on a seamless dark charcoal grey studio backdrop (#3B3D42) with soft subtle floor reflection and contact shadow (matching New folder/tp2 (2) and tp2 (12)).',
    '05-rear': 'Style: full-bleed photorealistic rear/rear-three-quarter automotive photograph, clean natural golden-hour coastal tarmac or dark charcoal studio backdrop (matching New folder/tp2 (1) and tp2 (3)). Sharp focus, natural shadows.',
    '06-dashboard': 'Style: full-bleed photorealistic wide-angle interior dashboard photograph taken from between the rear/front seats looking straight forward, showing steering wheel, digital cluster, infotainment screen, console, and front seats in crisp natural daylight (matching New folder/tp2 (10)).',
    '07-trunk': 'Style: full-bleed photorealistic open boot/cargo bay photograph, clean empty carpeted compartment, sharp even lighting, real automotive listing photography quality.',
    '08-engine': 'Style: full-bleed photorealistic overhead close-up photograph looking down into the open bonnet/engine bay showing clean engine cover, intake, battery, coolant reservoir, and painted fender edges (matching New folder/tp2 (11)).'
  };

  return [
    `Full-bleed photorealistic 4:3 automotive photograph (${view.key}).`,
    `Vehicle: ${specParts} (${colour}).`,
    refLine,
    `View: ${view.angle}.`,
    styleByView[view.key] || 'Style: full-bleed photorealistic editorial automotive photograph, sharp focus, clean neutral dark charcoal studio (#3B3D42), soft overhead studio lighting.',
    'Market: Kenyan right-hand drive (steering wheel on the right side).',
    'Rules: NO borders, NO headers, NO cards, NO vector/SVG graphics, NO readable number plates, NO text, NO watermarks, NO extra logos, NO people, NO other objects.'
  ].join(' ');
}

function emptyViewsMap() {
  const views = {};
  for (const v of VIEWS) views[v.key] = 'missing';
  return views;
}

function computeStatus(viewsMap, attempts, maxAttempts, lastError) {
  const vals = VIEWS.map((v) => viewsMap[v.key]);
  const doneCount = vals.filter((s) => s === 'done').length;
  if (doneCount === VIEWS.length) return 'complete';
  if (doneCount > 0) return 'partial';
  if (lastError && attempts >= maxAttempts) return 'failed';
  return 'pending';
}

function detectExistingViews(slug) {
  const dir = illustrativeDir(slug);
  const views = emptyViewsMap();
  for (const v of VIEWS) {
    const master = path.join(dir, `${v.key}.webp`);
    if (fs.existsSync(master) && fs.statSync(master).size >= MIN_IMAGE_BYTES) {
      views[v.key] = 'done';
    }
  }
  return views;
}

// --- WebP mastering via sharp ---
async function writeWebpSet(sourceBufferOrPath, slug, viewKey) {
  const dir = illustrativeDir(slug);
  fs.mkdirSync(dir, { recursive: true });
  const results = [];
  for (const d of DERIVATIVES) {
    const outPath = path.join(dir, `${viewKey}${d.suffix}.webp`);
    await sharp(sourceBufferOrPath)
      .resize(d.width, d.height, { fit: 'cover', position: 'centre' })
      .webp({ quality: d.quality, effort: 5 })
      .toFile(outPath);
    const bytes = fs.statSync(outPath).size;
    results.push({ path: relPosix(outPath), width: d.width, height: d.height, bytes });
  }
  return results;
}

// --- Error classification (never include secrets) ---
function sanitizeError(msg) {
  let s = String(msg || 'Unknown error');
  for (const key of ['GEMINI_API_KEY', 'OPENAI_API_KEY', 'API_KEY']) {
    const val = process.env[key];
    if (val && val.length >= 6) s = s.split(val).join(`[REDACTED:${key}]`);
  }
  return s.slice(0, 500);
}

function isQuotaExhaustedError(err) {
  const s = String(err && err.message || err);
  return /RESOURCE_EXHAUSTED|quota.*exceeded|exhausted.*capacity|billing/i.test(s);
}

function isRateLimitError(err) {
  const s = String(err && err.message || err);
  return /\b429\b|rate.?limit|too.?many.?requests|cirrussearch-too-busy/i.test(s) && !isQuotaExhaustedError(err);
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// --- Providers ---
async function generateWithGemini({ prompt, referencePath }) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    const err = new Error('Missing GEMINI_API_KEY in environment.');
    err.fatal = true;
    throw err;
  }
  const model = process.env.GEMINI_IMAGE_MODEL || 'gemini-2.5-flash-image';
  const usePredict = /^imagen/i.test(model);

  if (usePredict) {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:predict`;
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey
      },
      body: JSON.stringify({
        instances: [{ prompt }],
        parameters: { sampleCount: 1, aspectRatio: '4:3' }
      })
    });
    if (!res.ok) {
      const body = await res.text().catch(() => '');
      const err = new Error(`Gemini HTTP ${res.status}: ${body.slice(0, 300)}`);
      if (res.status === 401 || res.status === 403 || res.status === 404) err.fatal = true;
      throw err;
    }
    const data = await res.json();
    const b64 = data && data.predictions && data.predictions[0] && data.predictions[0].bytesBase64Encoded;
    if (!b64) {
      throw new Error('Gemini predict response missing predictions[0].bytesBase64Encoded');
    }
    return Buffer.from(b64, 'base64');
  }

  // Gemini native image generation (:generateContent) — supports chaining 01-hero as inline reference
  const parts = [];
  if (referencePath && fs.existsSync(referencePath)) {
    const refBuf = fs.readFileSync(referencePath);
    const mimeType = referencePath.toLowerCase().endsWith('.webp') ? 'image/webp'
      : referencePath.toLowerCase().endsWith('.png') ? 'image/png' : 'image/jpeg';
    parts.push({ inlineData: { mimeType, data: refBuf.toString('base64') } });
  }
  parts.push({ text: prompt });

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': apiKey
    },
    body: JSON.stringify({
      contents: [{ role: 'user', parts }],
      generationConfig: {
        responseModalities: ['IMAGE', 'TEXT'],
        imageConfig: { aspectRatio: '4:3' }
      }
    })
  });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    const err = new Error(`Gemini HTTP ${res.status}: ${body.slice(0, 300)}`);
    if (res.status === 401 || res.status === 403 || res.status === 404) err.fatal = true;
    throw err;
  }
  const data = await res.json();
  const candidates = (data && data.candidates) || [];
  for (const c of candidates) {
    for (const p of (c.content && c.content.parts) || []) {
      const inline = p.inlineData || p.inline_data;
      if (inline && inline.data) {
        return Buffer.from(inline.data, 'base64');
      }
    }
  }
  throw new Error('Gemini generateContent response did not include an image part.');
}

async function cmdListModels() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    console.error('Missing GEMINI_API_KEY in environment.');
    process.exit(1);
  }
  const res = await fetch('https://generativelanguage.googleapis.com/v1beta/models', {
    headers: { 'x-goog-api-key': apiKey }
  });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    console.error(`ListModels HTTP ${res.status}: ${sanitizeError(body)}`);
    process.exit(1);
  }
  const data = await res.json();
  const models = (data.models || []).filter((m) =>
    /imagen|image/i.test(m.name || '') || /imagen|image/i.test(m.displayName || '')
  );
  if (!models.length) {
    console.log('No image-capable models returned for this API key.');
    return;
  }
  console.log('Image-capable models available for this key:');
  for (const m of models) {
    const shortName = String(m.name || '').replace(/^models\//, '');
    const methods = (m.supportedGenerationMethods || []).join(', ');
    console.log(`  - ${shortName}  [${methods}]`);
  }
}

async function generateWithCommand({ cmd, job }) {
  if (!cmd) {
    const err = new Error('Missing IMAGE_GEN_CMD env var or --cmd="..." for --provider=command.');
    err.fatal = true;
    throw err;
  }
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pcy-img-'));
  const jobFile = path.join(tmpDir, 'job.json');
  const rawOut = path.join(tmpDir, 'out.png');
  try {
    fs.writeFileSync(jobFile, JSON.stringify({ ...job, outputPath: rawOut }, null, 2), 'utf8');
    const parts = cmd.match(/(?:[^\s"]+|"[^"]*")+/g).map((p) => p.replace(/^"|"$/g, ''));
    execFileSync(parts[0], [...parts.slice(1), '--job', jobFile], {
      stdio: 'inherit',
      timeout: 300000
    });
    if (!fs.existsSync(rawOut)) {
      throw new Error(`Command finished but did not write expected output: ${rawOut}`);
    }
    return fs.readFileSync(rawOut);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

async function runWithRetry(fn, { maxRetries = 3, baseDelayMs = 2000 }) {
  let attempt = 0;
  while (true) {
    attempt++;
    try {
      return await fn();
    } catch (err) {
      if (err.fatal || isQuotaExhaustedError(err)) throw err;
      const retryable = isRateLimitError(err) || /HTTP 5\d\d|ECONNRESET|ETIMEDOUT|fetch failed/i.test(String(err.message || ''));
      if (!retryable || attempt > maxRetries) throw err;
      const wait = baseDelayMs * Math.pow(2, attempt - 1) + Math.floor(Math.random() * 500);
      console.warn(`  Retry ${attempt}/${maxRetries} after ${wait}ms (${sanitizeError(err.message)})`);
      await sleep(wait);
    }
  }
}

// --- Commands ---
function cmdInit(fleet) {
  const existing = loadQueue();
  const bySlug = new Map((existing && existing.items || []).map((i) => [i.slug, i]));
  const flagships = new Set(fleet.regions.map((r) => r.flagship));

  const items = fleet.vehicles.map((v) => {
    const prev = bySlug.get(v.slug);
    const detected = detectExistingViews(v.slug);
    const views = prev ? { ...emptyViewsMap(), ...prev.views } : emptyViewsMap();
    for (const vw of VIEWS) {
      if (detected[vw.key] === 'done') views[vw.key] = 'done';
    }
    const attempts = prev ? prev.attempts || 0 : 0;
    const err = prev ? prev.error || null : null;
    return {
      slug: v.slug,
      region: v.region,
      priority: flagships.has(v.slug) ? 1 : 2,
      make: v.make,
      model: v.model,
      yearLabel: v.yearLabel,
      factoryColorHex: v.factoryColorHex,
      status: computeStatus(views, attempts, 3, err),
      attempts,
      views,
      reference: views['01-hero'] === 'done'
        ? relPosix(path.join(illustrativeDir(v.slug), '01-hero.webp'))
        : null,
      assumptions: buildAssumptions(v),
      error: err,
      updatedAt: new Date().toISOString()
    };
  });

  // Sort flagships first, then original fleet order
  items.sort((a, b) => a.priority - b.priority);

  const queue = {
    schemaVersion: 1,
    scope: { vehicles: fleet.vehicles.length, viewsPerVehicle: VIEWS.length, totalExpectedMasters: fleet.vehicles.length * VIEWS.length },
    mode: 'supplement',
    targetPattern: 'media/cars/<slug>/illustrative/<view>.webp',
    updatedAt: new Date().toISOString(),
    items
  };
  saveQueue(queue);
  const summary = summarizeQueue(queue);
  console.log(`Initialized data/media-image-queue.json: ${summary.total} vehicles (${summary.complete} complete, ${summary.partial} partial, ${summary.pending} pending, ${summary.failed} failed; ${summary.imagesDelivered}/${summary.expectedImages} masters present).`);
}

function summarizeQueue(queue) {
  let complete = 0, partial = 0, pending = 0, failed = 0, imagesDelivered = 0;
  for (const item of queue.items) {
    if (item.status === 'complete') complete++;
    else if (item.status === 'partial') partial++;
    else if (item.status === 'failed') failed++;
    else pending++;
    for (const v of VIEWS) {
      if (item.views && item.views[v.key] === 'done') imagesDelivered++;
    }
  }
  return {
    total: queue.items.length,
    expectedImages: queue.items.length * VIEWS.length,
    complete, partial, pending, failed, imagesDelivered
  };
}

function cmdStatus() {
  const queue = loadQueue();
  if (!queue) {
    console.error('Queue not initialized. Run: node scripts/generate-illustrative-sets.mjs init');
    process.exit(1);
  }
  const s = summarizeQueue(queue);
  console.log([
    `Scope: ${s.total} vehicles / ${s.expectedImages} expected views (mode: ${queue.mode})`,
    `Complete 8/8: ${s.complete}`,
    `Partial: ${s.partial}`,
    `Pending: ${s.pending}`,
    `Failed: ${s.failed}`,
    `Images delivered: ${s.imagesDelivered}`,
    `Updated: ${queue.updatedAt}`
  ].join('\n'));
}

async function cmdRun(fleet, args) {
  let queue = loadQueue();
  if (!queue) {
    cmdInit(fleet);
    queue = loadQueue();
  }
  const bySlugVehicle = new Map(fleet.vehicles.map((v) => [v.slug, v]));
  const provider = args.get('provider', 'dry-run');
  const waveSize = Math.max(1, parseInt(args.get('wave-size', '5'), 10) || 5);
  const offset = Math.max(0, parseInt(args.get('offset', '0'), 10) || 0);
  const maxAttempts = Math.max(1, parseInt(args.get('max-attempts', '3'), 10) || 3);
  const delayMs = Math.max(0, parseInt(args.get('delay-ms', '1000'), 10) || 1000);
  const slugFilter = args.get('slug', '');
  const regionFilter = args.get('region', '');
  const cmd = args.get('cmd', process.env.IMAGE_GEN_CMD || '');
  const overwrite = args.has('overwrite');

  let candidates = queue.items.filter((item) => {
    if (slugFilter && item.slug !== slugFilter) return false;
    if (regionFilter && item.region !== regionFilter) return false;
    if (args.flagshipsOnly && item.priority !== 1) return false;
    if (!overwrite && item.status === 'complete') return false;
    if (!overwrite && item.attempts >= maxAttempts && item.status === 'failed') return false;
    return true;
  });

  candidates = candidates.slice(offset, offset + waveSize);
  console.log(`Wave plan: ${candidates.length} vehicle(s), provider=${provider}, mode=${queue.mode}`);

  let haltedReason = null;
  for (const item of candidates) {
    const vehicle = bySlugVehicle.get(item.slug);
    if (!vehicle) continue;
    item.status = 'in_progress';
    item.attempts = (item.attempts || 0) + (provider === 'dry-run' ? 0 : 1);
    item.error = null;
    item.updatedAt = new Date().toISOString();
    if (provider !== 'dry-run') saveQueue(queue);

    console.log(`\n[${item.slug}] ${vehicle.yearLabel} ${vehicle.make} ${vehicle.model} (${vehicle.factoryColorHex})`);

    for (const view of VIEWS) {
      if (!overwrite && item.views[view.key] === 'done') {
        console.log(`  SKIP ${view.key} (already done)`);
        continue;
      }
      const hasRef = view.key !== '01-hero' && item.views['01-hero'] === 'done';
      const refPath = hasRef ? path.join(illustrativeDir(item.slug), '01-hero.webp') : null;
      const prompt = buildPrompt(vehicle, view, hasRef);

      if (provider === 'dry-run') {
        console.log(`  DRY-RUN ${view.key} (ref: ${hasRef ? relPosix(refPath) : 'none'})`);
        continue;
      }

      try {
        const buffer = await runWithRetry(async () => {
          if (provider === 'gemini') {
            return generateWithGemini({ prompt, referencePath: refPath });
          }
          if (provider === 'command') {
            return generateWithCommand({
              cmd,
              job: {
                slug: item.slug,
                view: view.key,
                prompt,
                referencePath: refPath,
                colorHex: vehicle.factoryColorHex,
                width: 1600,
                height: 1200,
                make: vehicle.make,
                model: vehicle.model,
                yearLabel: vehicle.yearLabel
              }
            });
          }
          const err = new Error(`Unknown provider: ${provider}. Use dry-run, command, or gemini.`);
          err.fatal = true;
          throw err;
        }, { maxRetries: 3, baseDelayMs: Math.max(1000, delayMs) });

        await writeWebpSet(buffer, item.slug, view.key);
        item.views[view.key] = 'done';
        if (view.key === '01-hero') {
          item.reference = relPosix(path.join(illustrativeDir(item.slug), '01-hero.webp'));
        }
        console.log(`  OK ${view.key} -> 1600x1200 + 960x720 + 480x360 WebP`);
        if (delayMs > 0) await sleep(delayMs);
      } catch (err) {
        const cleanErr = sanitizeError(err.message);
        item.error = `${view.key}: ${cleanErr}`;
        console.error(`  FAIL ${view.key}: ${cleanErr}`);
        if (err.fatal || isQuotaExhaustedError(err)) {
          haltedReason = cleanErr;
          break;
        }
      }
    }

    if (provider !== 'dry-run') {
      item.status = computeStatus(item.views, item.attempts, maxAttempts, item.error);
      item.updatedAt = new Date().toISOString();
      saveQueue(queue);
    }

    if (haltedReason) {
      console.error(`\nHalting wave cleanly: ${haltedReason}`);
      break;
    }
  }
}

async function cmdValidate(fleet, args) {
  let queue = loadQueue();
  if (!queue) {
    cmdInit(fleet);
    queue = loadQueue();
  }
  const slugFilter = args.get('slug', '');
  const regionFilter = args.get('region', '');
  const targets = queue.items.filter((item) => {
    if (slugFilter && item.slug !== slugFilter) return false;
    if (regionFilter && item.region !== regionFilter) return false;
    return true;
  });

  let validMasters = 0;
  let validDerivatives = 0;
  const issues = [];

  for (const item of targets) {
    const dir = illustrativeDir(item.slug);
    const seenHashes = new Map();
    const views = emptyViewsMap();
    let anyFile = false;

    for (const v of VIEWS) {
      const masterPath = path.join(dir, `${v.key}.webp`);
      if (!fs.existsSync(masterPath)) continue;
      anyFile = true;

      try {
        const buf = fs.readFileSync(masterPath);
        if (buf.length < MIN_IMAGE_BYTES) {
          issues.push(`${item.slug}/${v.key}.webp: too small (${buf.length} bytes)`);
          continue;
        }
        if (buf.length > MAX_MASTER_BYTES) {
          issues.push(`${item.slug}/${v.key}.webp: exceeds 1.5 MB (${(buf.length / 1024 / 1024).toFixed(2)} MB)`);
        }
        const meta = await sharp(buf).metadata();
        if (meta.format !== 'webp' && meta.format !== 'jpeg') {
          issues.push(`${item.slug}/${v.key}.webp: unexpected format (${meta.format})`);
          continue;
        }
        const ratio = meta.width / meta.height;
        if (Math.abs(ratio - EXPECTED_ASPECT) > ASPECT_TOLERANCE) {
          issues.push(`${item.slug}/${v.key}.webp: aspect ratio ${ratio.toFixed(3)} != 4:3`);
          continue;
        }
        if (meta.width !== 1600 || meta.height !== 1200) {
          issues.push(`${item.slug}/${v.key}.webp: unexpected master dimensions ${meta.width}x${meta.height} (expected 1600x1200)`);
        }
        const hash = crypto.createHash('sha256').update(buf).digest('hex');
        if (seenHashes.has(hash)) {
          issues.push(`${item.slug}/${v.key}.webp: duplicate image content of ${seenHashes.get(hash)}`);
          continue;
        }
        seenHashes.set(hash, v.key);
        views[v.key] = 'done';
        validMasters++;

        for (const d of DERIVATIVES.slice(1)) {
          const dp = path.join(dir, `${v.key}${d.suffix}.webp`);
          if (!fs.existsSync(dp)) {
            issues.push(`${item.slug}/${v.key}${d.suffix}.webp: missing derivative`);
            continue;
          }
          const dm = await sharp(dp).metadata();
          if (dm.format !== 'webp' || dm.width !== d.width || dm.height !== d.height) {
            issues.push(`${item.slug}/${v.key}${d.suffix}.webp: invalid derivative (${dm.format} ${dm.width}x${dm.height})`);
          } else {
            validDerivatives++;
          }
        }
      } catch (err) {
        issues.push(`${item.slug}/${v.key}.webp: unreadable (${sanitizeError(err.message)})`);
      }
    }

    if (anyFile || item.status === 'complete' || item.status === 'partial') {
      item.views = views;
      item.reference = views['01-hero'] === 'done' ? relPosix(path.join(dir, '01-hero.webp')) : null;
      item.status = computeStatus(views, item.attempts || 0, 3, item.error);
      item.updatedAt = new Date().toISOString();
    }
  }

  saveQueue(queue);

  const s = summarizeQueue(queue);
  const partialList = queue.items.filter((i) => i.status === 'partial').map((i) => {
    const missing = VIEWS.filter((v) => i.views[v.key] !== 'done').map((v) => v.key);
    return `${i.slug} (missing: ${missing.join(', ')})`;
  });

  console.log([
    `Scope: ${s.total} vehicles / ${s.expectedImages} expected views`,
    `Checked targets: ${targets.length} vehicle(s)`,
    `Valid masters in check: ${validMasters}`,
    `Valid derivatives in check: ${validDerivatives}`,
    `Complete 8/8: ${s.complete}`,
    `Partial: ${s.partial}${partialList.length ? ' — ' + partialList.join('; ') : ''}`,
    `Failed: ${s.failed}`,
    `Issues found: ${issues.length}`
  ].join('\n'));
  if (issues.length) {
    for (const issue of issues) console.error(`  - ${issue}`);
    process.exitCode = 1;
  }
}

function cmdReport() {
  const queue = loadQueue();
  if (!queue) {
    console.error('Queue not initialized. Run: node scripts/generate-illustrative-sets.mjs init');
    process.exit(1);
  }
  const s = summarizeQueue(queue);
  const partials = queue.items
    .filter((i) => i.status === 'partial')
    .map((i) => `${i.slug}: missing ${VIEWS.filter((v) => i.views[v.key] !== 'done').map((v) => v.key).join(', ')}`);
  const failed = queue.items
    .filter((i) => i.status === 'failed')
    .map((i) => `${i.slug}: ${i.error || 'unknown error'}`);

  console.log([
    `Scope: ${s.total} vehicles / ${s.expectedImages} expected views`,
    `Complete 8/8: ${s.complete}`,
    `Partial: ${s.partial}${partials.length ? ' (' + partials.join('; ') + ')' : ''}`,
    `Failed: ${s.failed}${failed.length ? ' (' + failed.join('; ') + ')' : ''}`,
    `Images delivered: ${s.imagesDelivered}`,
    `Manifest updated: no (supplement mode -> media/cars/<slug>/illustrative/)`,
    `Registry regenerated: no`,
    `Blockers: image generation API/local model credentials required for remaining ${s.expectedImages - s.imagesDelivered} views`,
    `Next step: node scripts/generate-illustrative-sets.mjs run --wave-size=5 --provider=<gemini|command>`
  ].join('\n'));
}

// --- Entrypoint ---
async function main() {
  const argv = process.argv.slice(2);
  const sub = argv[0] && !argv[0].startsWith('--') ? argv[0] : 'status';
  const args = parseArgs(argv.slice(sub === argv[0] ? 1 : 0));
  const fleet = loadFleet();

  if (sub === 'init') cmdInit(fleet);
  else if (sub === 'status') cmdStatus();
  else if (sub === 'list-models') await cmdListModels();
  else if (sub === 'run') await cmdRun(fleet, args);
  else if (sub === 'validate') await cmdValidate(fleet, args);
  else if (sub === 'report') cmdReport();
  else {
    console.error(`Unknown command: ${sub}. Use init | status | list-models | run | validate | report`);
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(sanitizeError(err.message));
  process.exit(1);
});
