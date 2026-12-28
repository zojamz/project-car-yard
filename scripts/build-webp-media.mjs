#!/usr/bin/env node
/**
 * Build WebP media for Project Car Yard / Nyumba Motors:
 *   - Part B: Convert every existing real .jpg in media/cars/<slug>/ to .webp
 *             (preserving original .jpg files untouched).
 *   - Part A: Populate all 326 vehicles x 8 views = 2,608 WebP masters
 *             (1600x1200) plus 960x720 and 480x360 derivatives in
 *             media/cars/<slug>/illustrative/.
 *             - Preserves any existing valid illustrative .webp (e.g. Porsche AI set).
 *             - Composites real hero.jpg / front.jpg / rear.jpg where available.
 *             - Generates clean studio-style SVG->WebP technical cards for missing angles.
 */

import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import sharp from 'sharp';

const ROOT = process.cwd();
const MEDIA_CARS = path.join(ROOT, 'media', 'cars');
const QUEUE_PATH = path.join(ROOT, 'data', 'media-image-queue.json');

const REGION_FILES = [
  'germany', 'usa', 'japan', 'china', 'europe', 'south-korea',
  'india', 'australia', 'africa', 'south-america', 'eurasia', 'middle-east-sea'
];

const VIEWS = [
  { key: '01-hero', label: 'FRONT 3/4 HERO', short: 'HERO', sourceFile: ['hero.jpg'], note: 'Exterior front three-quarter studio view' },
  { key: '02-front', label: 'STRAIGHT-ON FRONT', short: 'FRONT', sourceFile: ['front.jpg'], note: 'Symmetrical front elevation' },
  { key: '03-left_side', label: 'LEFT SIDE PROFILE', short: 'LEFT SIDE', sourceFile: ['left.jpg', 'side.jpg'], note: 'Perpendicular left profile elevation' },
  { key: '04-right_side', label: 'RIGHT SIDE PROFILE', short: 'RIGHT SIDE', sourceFile: ['right.jpg', 'side.jpg'], note: 'Perpendicular right profile elevation' },
  { key: '05-rear', label: 'STRAIGHT-ON REAR', short: 'REAR', sourceFile: ['rear.jpg', 'ext-rear.jpg'], note: 'Symmetrical rear elevation' },
  { key: '06-dashboard', label: 'INTERIOR · RHD DASHBOARD', short: 'DASHBOARD', sourceFile: ['dashboard.jpg', 'interior.jpg'], note: 'Right-hand drive cockpit (Kenya spec)' },
  { key: '07-trunk', label: 'BOOT / CARGO BAY', short: 'TRUNK', sourceFile: ['trunk.jpg', 'boot.jpg'], note: 'Open boot / cargo compartment' },
  { key: '08-engine', label: 'ENGINE BAY', short: 'ENGINE', sourceFile: ['engine.jpg'], note: 'Open bonnet · powertrain compartment' }
];

const DERIVATIVES = [
  { suffix: '', width: 1600, height: 1200, quality: 84 },
  { suffix: '-960x720', width: 960, height: 720, quality: 82 },
  { suffix: '-480x360', width: 480, height: 360, quality: 80 }
];

const CONCURRENCY = Math.max(2, Math.min(8, Number(process.env.WEBP_CONCURRENCY || 8)));

function escXml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function safeHex(hex, fallback = '#2B3A4A') {
  return /^#[0-9a-fA-F]{6}$/.test(hex || '') ? hex : fallback;
}

function hexLuminance(hex) {
  const h = safeHex(hex).slice(1);
  const r = parseInt(h.slice(0, 2), 16) / 255;
  const g = parseInt(h.slice(2, 4), 16) / 255;
  const b = parseInt(h.slice(4, 6), 16) / 255;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function loadFleet() {
  const sandbox = { window: {}, console };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  for (const r of REGION_FILES) {
    const file = path.join(ROOT, 'src', 'data', 'cars', `${r}.js`);
    vm.runInContext(fs.readFileSync(file, 'utf8'), sandbox, { filename: file });
  }
  const idx = path.join(ROOT, 'src', 'data', 'cars', 'index.js');
  vm.runInContext(fs.readFileSync(idx, 'utf8'), sandbox, { filename: idx });
  return sandbox.window.NyumbaFleet.vehicles;
}

function iconForView(viewKey, paintHex, strokeDark) {
  const body = paintHex;
  const ink = strokeDark;
  switch (viewKey) {
    case '02-front':
      return `
        <g transform="translate(800, 560)">
          <ellipse cx="0" cy="185" rx="340" ry="26" fill="rgba(15,23,42,0.13)"/>
          <!-- Wheels -->
          <rect x="-270" y="75" width="76" height="106" rx="18" fill="#1e293b"/>
          <rect x="194" y="75" width="76" height="106" rx="18" fill="#1e293b"/>
          <!-- Main body -->
          <path d="M-285,80 Q-295,10 -240,-20 L-175,-125 Q-145,-155 0,-155 Q145,-155 175,-125 L240,-20 Q295,10 285,80 L285,120 Q285,145 255,145 L-255,145 Q-285,145 -285,120 Z" fill="${body}" stroke="${ink}" stroke-width="4"/>
          <!-- Windshield -->
          <path d="M-190,-22 L-145,-112 Q-120,-130 0,-130 Q120,-130 145,-112 L190,-22 Z" fill="#cbd5e1" fill-opacity="0.72" stroke="${ink}" stroke-width="3"/>
          <!-- Headlights -->
          <path d="M-255,12 L-150,24 L-165,58 L-260,48 Z" fill="#f8fafc" stroke="${ink}" stroke-width="2.5"/>
          <path d="M255,12 L150,24 L165,58 L260,48 Z" fill="#f8fafc" stroke="${ink}" stroke-width="2.5"/>
          <!-- Grille -->
          <rect x="-118" y="34" width="236" height="62" rx="14" fill="#0f172a" stroke="${ink}" stroke-width="2"/>
          <line x1="-105" y1="54" x2="105" y2="54" stroke="#475569" stroke-width="3"/>
          <line x1="-105" y1="74" x2="105" y2="74" stroke="#475569" stroke-width="3"/>
          <!-- Mirrors -->
          <rect x="-268" y="-38" width="52" height="28" rx="10" fill="${body}" stroke="${ink}" stroke-width="3"/>
          <rect x="216" y="-38" width="52" height="28" rx="10" fill="${body}" stroke="${ink}" stroke-width="3"/>
          <!-- Blank plate -->
          <rect x="-66" y="106" width="132" height="28" rx="5" fill="#f1f5f9" stroke="#64748b" stroke-width="2"/>
        </g>`;
    case '03-left_side':
    case '04-right_side': {
      const flip = viewKey === '04-right_side' ? 'scale(-1,1)' : '';
      return `
        <g transform="translate(800, 565) ${flip}">
          <ellipse cx="0" cy="175" rx="440" ry="26" fill="rgba(15,23,42,0.13)"/>
          <!-- Body silhouette -->
          <path d="M-430,85 L-420,10 Q-405,-20 -330,-30 L-195,-45 L-60,-138 Q40,-158 185,-145 L295,-48 L395,-20 Q435,-5 430,85 L430,115 Q430,130 405,130 L-405,130 Q-430,130 -430,115 Z" fill="${body}" stroke="${ink}" stroke-width="4"/>
          <!-- Windows -->
          <path d="M-155,-42 L-50,-118 Q35,-134 150,-124 L250,-45 Z" fill="#cbd5e1" fill-opacity="0.72" stroke="${ink}" stroke-width="3"/>
          <line x1="35" y1="-128" x2="30" y2="-44" stroke="${ink}" stroke-width="4"/>
          <!-- Headlight / Taillight accents -->
          <rect x="-428" y="8" width="42" height="24" rx="8" fill="#f8fafc" stroke="${ink}" stroke-width="2"/>
          <rect x="386" y="8" width="42" height="26" rx="6" fill="#dc2626" stroke="${ink}" stroke-width="2"/>
          <!-- Wheels -->
          <circle cx="-250" cy="122" r="78" fill="#0f172a"/>
          <circle cx="-250" cy="122" r="52" fill="#cbd5e1" stroke="#334155" stroke-width="4"/>
          <circle cx="-250" cy="122" r="14" fill="#334155"/>
          <circle cx="250" cy="122" r="78" fill="#0f172a"/>
          <circle cx="250" cy="122" r="52" fill="#cbd5e1" stroke="#334155" stroke-width="4"/>
          <circle cx="250" cy="122" r="14" fill="#334155"/>
        </g>`;
    }
    case '05-rear':
      return `
        <g transform="translate(800, 560)">
          <ellipse cx="0" cy="185" rx="340" ry="26" fill="rgba(15,23,42,0.13)"/>
          <rect x="-270" y="75" width="76" height="106" rx="18" fill="#1e293b"/>
          <rect x="194" y="75" width="76" height="106" rx="18" fill="#1e293b"/>
          <path d="M-285,80 Q-295,10 -240,-20 L-175,-125 Q-145,-155 0,-155 Q145,-155 175,-125 L240,-20 Q295,10 285,80 L285,120 Q285,145 255,145 L-255,145 Q-285,145 -285,120 Z" fill="${body}" stroke="${ink}" stroke-width="4"/>
          <!-- Rear glass -->
          <path d="M-185,-25 L-140,-112 Q-115,-128 0,-128 Q115,-128 140,-112 L185,-25 Z" fill="#94a3b8" fill-opacity="0.72" stroke="${ink}" stroke-width="3"/>
          <!-- Taillights -->
          <rect x="-260" y="18" width="145" height="36" rx="8" fill="#dc2626" stroke="${ink}" stroke-width="2.5"/>
          <rect x="115" y="18" width="145" height="36" rx="8" fill="#dc2626" stroke="${ink}" stroke-width="2.5"/>
          <line x1="-115" y1="36" x2="115" y2="36" stroke="#b91c1c" stroke-width="6"/>
          <!-- Diffuser & exhausts -->
          <rect x="-210" y="106" width="420" height="39" rx="10" fill="#0f172a"/>
          <circle cx="-150" cy="126" r="13" fill="#475569" stroke="#cbd5e1" stroke-width="2"/>
          <circle cx="150" cy="126" r="13" fill="#475569" stroke="#cbd5e1" stroke-width="2"/>
          <rect x="-66" y="64" width="132" height="28" rx="5" fill="#f1f5f9" stroke="#64748b" stroke-width="2"/>
        </g>`;
    case '06-dashboard':
      return `
        <g transform="translate(800, 560)">
          <!-- Cabin frame -->
          <rect x="-420" y="-175" width="840" height="340" rx="34" fill="#1e293b" stroke="${ink}" stroke-width="4"/>
          <!-- Upper dash trim -->
          <path d="M-390,-65 Q0,-120 390,-65 L390,115 Q390,135 370,135 L-370,135 Q-390,135 -390,115 Z" fill="#334155"/>
          <rect x="-360" y="-14" width="720" height="10" rx="5" fill="${body}"/>
          <!-- Infotainment screen -->
          <rect x="-95" y="-58" width="190" height="96" rx="12" fill="#0f172a" stroke="#64748b" stroke-width="3"/>
          <rect x="-78" y="-42" width="156" height="64" rx="6" fill="#0ea5e9" fill-opacity="0.22"/>
          <!-- RHD Steering wheel (RIGHT side for Kenya market) -->
          <g transform="translate(215, 25)">
            <circle cx="0" cy="0" r="88" fill="none" stroke="#0f172a" stroke-width="20"/>
            <circle cx="0" cy="0" r="88" fill="none" stroke="#475569" stroke-width="4"/>
            <line x1="-76" y1="0" x2="76" y2="0" stroke="#0f172a" stroke-width="18"/>
            <line x1="0" y1="0" x2="0" y2="80" stroke="#0f172a" stroke-width="18"/>
            <circle cx="0" cy="0" r="24" fill="#1e293b" stroke="#64748b" stroke-width="3"/>
          </g>
          <!-- Instrument cluster behind RHD wheel -->
          <rect x="145" y="-68" width="140" height="36" rx="10" fill="#0f172a" stroke="#64748b" stroke-width="2"/>
          <!-- Left passenger vents -->
          <rect x="-330" y="10" width="160" height="32" rx="8" fill="#0f172a" stroke="#475569" stroke-width="2"/>
          <text x="215" y="148" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-size="18" font-weight="700" fill="#e2e8f0" letter-spacing="2">RHD · DRIVER SIDE</text>
          <text x="-220" y="148" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-size="18" font-weight="600" fill="#94a3b8" letter-spacing="2">PASSENGER</text>
        </g>`;
    case '07-trunk':
      return `
        <g transform="translate(800, 560)">
          <ellipse cx="0" cy="185" rx="360" ry="26" fill="rgba(15,23,42,0.13)"/>
          <!-- Open tailgate lid -->
          <path d="M-260,-155 L260,-155 L295,-45 L-295,-45 Z" fill="${body}" stroke="${ink}" stroke-width="4"/>
          <!-- Cargo opening -->
          <rect x="-270" y="-45" width="540" height="200" rx="22" fill="#0f172a" stroke="${body}" stroke-width="14"/>
          <!-- Floor carpet -->
          <polygon points="-240,145 240,145 190,45 -190,45" fill="#334155"/>
          <line x1="-180" y1="78" x2="180" y2="78" stroke="#475569" stroke-width="3" stroke-dasharray="10 8"/>
          <line x1="-210" y1="112" x2="210" y2="112" stroke="#475569" stroke-width="3" stroke-dasharray="10 8"/>
          <!-- Side panels -->
          <polygon points="-240,-20 -190,45 -190,145 -240,145" fill="#1e293b"/>
          <polygon points="240,-20 190,45 190,145 240,145" fill="#1e293b"/>
          <!-- Struts -->
          <line x1="-255" y1="-45" x2="-230" y2="-135" stroke="#94a3b8" stroke-width="6"/>
          <line x1="255" y1="-45" x2="230" y2="-135" stroke="#94a3b8" stroke-width="6"/>
        </g>`;
    case '08-engine':
      return `
        <g transform="translate(800, 560)">
          <ellipse cx="0" cy="185" rx="370" ry="26" fill="rgba(15,23,42,0.13)"/>
          <!-- Open bonnet frame -->
          <rect x="-320" y="-140" width="640" height="295" rx="28" fill="#1e293b" stroke="${body}" stroke-width="16"/>
          <!-- Engine cover block -->
          <rect x="-175" y="-80" width="350" height="175" rx="20" fill="#334155" stroke="#64748b" stroke-width="4"/>
          <rect x="-125" y="-45" width="250" height="105" rx="12" fill="#0f172a"/>
          <!-- Cylinder / accent lines -->
          <line x1="-95" y1="-20" x2="95" y2="-20" stroke="${body}" stroke-width="6"/>
          <line x1="-95" y1="8" x2="95" y2="8" stroke="#475569" stroke-width="5"/>
          <line x1="-95" y1="36" x2="95" y2="36" stroke="#475569" stroke-width="5"/>
          <!-- Intake / coolant / battery -->
          <rect x="-285" y="-95" width="85" height="90" rx="10" fill="#0f172a" stroke="#64748b" stroke-width="3"/>
          <circle cx="240" cy="-50" r="34" fill="#0f172a" stroke="#94a3b8" stroke-width="4"/>
          <circle cx="240" cy="40" r="28" fill="#f59e0b" fill-opacity="0.3" stroke="#f59e0b" stroke-width="3"/>
          <rect x="-285" y="25" width="85" height="80" rx="10" fill="#0f172a" stroke="#ef4444" stroke-width="3"/>
        </g>`;
    default:
      return '';
  }
}

function buildCardSvg(vehicle, view, hasCompositeImage = false) {
  const paint = safeHex(vehicle.factoryColorHex);
  const paintLight = hexLuminance(paint) > 0.72;
  const strokeDark = paintLight ? '#334155' : '#0f172a';
  const make = escXml((vehicle.make || '').toUpperCase());
  const model = escXml(vehicle.model || '');
  const year = escXml(vehicle.yearLabel || vehicle.year || '');
  const id = escXml(vehicle.id || '');
  const country = escXml((vehicle.country || vehicle.region || '').toUpperCase());
  const vClass = escXml((vehicle.vehicleClass || '').toUpperCase());
  const drivetrain = escXml(vehicle.drivetrain || '');
  const powertrain = escXml(vehicle.powertrain || '');
  const specs = vehicle.specs || {};
  const specLine = escXml([specs.engine, specs.power, specs.transmission].filter(Boolean).join('  ·  ') || 'Factory standard specification');
  const viewLabel = escXml(view.label);
  const viewNote = escXml(view.note);

  const centerArt = hasCompositeImage
    ? ''
    : iconForView(view.key, paint, strokeDark);

  const frameBox = hasCompositeImage
    ? `<rect x="110" y="190" width="1380" height="780" rx="18" fill="none" stroke="rgba(15,23,42,0.12)" stroke-width="2"/>`
    : `<rect x="110" y="190" width="1380" height="780" rx="18" fill="rgba(255,255,255,0.42)" stroke="rgba(15,23,42,0.10)" stroke-width="2"/>
       <line x1="110" y1="745" x2="1490" y2="745" stroke="rgba(15,23,42,0.08)" stroke-width="2"/>`;

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="1200" viewBox="0 0 1600 1200">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#f1f3f6"/>
      <stop offset="68%" stop-color="#e5e8ed"/>
      <stop offset="100%" stop-color="#d8dde4"/>
    </linearGradient>
    <linearGradient id="bar" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="${paint}"/>
      <stop offset="100%" stop-color="${paint}" stop-opacity="0.72"/>
    </linearGradient>
  </defs>
  <rect width="1600" height="1200" fill="url(#bg)"/>
  <rect x="0" y="0" width="1600" height="10" fill="url(#bar)"/>

  <!-- Header -->
  <text x="110" y="88" font-family="Segoe UI, Arial, sans-serif" font-size="22" font-weight="700" fill="#64748b" letter-spacing="4">${make}  ·  ${year}  ·  ${id}</text>
  <text x="110" y="148" font-family="Segoe UI, Arial, sans-serif" font-size="54" font-weight="800" fill="#0f172a">${model}</text>

  <!-- View Pill -->
  <rect x="1130" y="64" width="360" height="54" rx="27" fill="#0f172a"/>
  <text x="1310" y="99" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-size="20" font-weight="700" fill="#f8fafc" letter-spacing="2.2">${viewLabel}</text>
  <text x="1490" y="148" text-anchor="end" font-family="Segoe UI, Arial, sans-serif" font-size="18" font-weight="600" fill="#475569">${viewNote}</text>

  <!-- Studio Canvas Frame -->
  ${frameBox}
  ${centerArt}

  <!-- Paint swatch pill -->
  <g transform="translate(145, 912)">
    <rect x="0" y="-26" width="215" height="42" rx="21" fill="#ffffff" stroke="rgba(15,23,42,0.12)" stroke-width="1.5"/>
    <circle cx="24" cy="-5" r="12" fill="${paint}" stroke="rgba(15,23,42,0.22)" stroke-width="1.5"/>
    <text x="48" y="2" font-family="Segoe UI, Arial, sans-serif" font-size="17" font-weight="700" fill="#1e293b">PAINT ${escXml(paint.toUpperCase())}</text>
  </g>

  <!-- Class/Drivetrain chip -->
  <g transform="translate(380, 912)">
    <rect x="0" y="-26" width="340" height="42" rx="21" fill="#ffffff" stroke="rgba(15,23,42,0.12)" stroke-width="1.5"/>
    <text x="24" y="2" font-family="Segoe UI, Arial, sans-serif" font-size="17" font-weight="700" fill="#334155">${vClass} · ${powertrain} · ${drivetrain}</text>
  </g>

  <!-- Footer -->
  <text x="110" y="1038" font-family="Segoe UI, Arial, sans-serif" font-size="24" font-weight="700" fill="#0f172a">${specLine}</text>
  <text x="110" y="1086" font-family="Segoe UI, Arial, sans-serif" font-size="19" font-weight="600" fill="#64748b" letter-spacing="2">NYUMBA MOTORS  ·  ${country}  ·  ${escXml(view.key)}.webp</text>

  <!-- Disclosure tag -->
  <rect x="1195" y="1044" width="295" height="46" rx="10" fill="rgba(15,23,42,0.08)" stroke="rgba(15,23,42,0.16)" stroke-width="1.5"/>
  <text x="1342" y="1074" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-size="18" font-weight="700" fill="#334155" letter-spacing="1.6">${hasCompositeImage ? 'VERIFIED PHOTO · WEBP' : 'ILLUSTRATIVE CARD'}</text>
</svg>`;
}

async function writeWithDerivatives(baseBuffer, outDir, viewKey) {
  const masterPath = path.join(outDir, `${viewKey}.webp`);
  const medPath = path.join(outDir, `${viewKey}-960x720.webp`);
  const smPath = path.join(outDir, `${viewKey}-480x360.webp`);
  await Promise.all([
    sharp(baseBuffer).webp({ quality: 84, effort: 3 }).toFile(masterPath),
    sharp(baseBuffer).resize(960, 720, { fit: 'cover' }).webp({ quality: 82, effort: 3 }).toFile(medPath),
    sharp(baseBuffer).resize(480, 360, { fit: 'cover' }).webp({ quality: 80, effort: 3 }).toFile(smPath)
  ]);
}

async function renderCompositeFromRealPhoto(vehicle, view, srcPhotoPath) {
  const svg = Buffer.from(buildCardSvg(vehicle, view, true));
  const photoBuf = await sharp(srcPhotoPath)
    .rotate()
    .resize(1340, 740, { fit: 'contain', background: { r: 235, g: 238, b: 242, alpha: 1 } })
    .toBuffer();

  return sharp(svg)
    .composite([{ input: photoBuf, left: 130, top: 210 }])
    .png({ compressionLevel: 1 })
    .toBuffer();
}

async function renderCardBuffer(vehicle, view) {
  return Buffer.from(buildCardSvg(vehicle, view, false));
}

async function convertExistingJpgToWebp(jpgPath) {
  const outPath = jpgPath.replace(/\.jpe?g$/i, '.webp');
  if (fs.existsSync(outPath) && fs.statSync(outPath).size > 1024) {
    return { status: 'skipped', outPath };
  }
  await sharp(jpgPath)
    .rotate()
    .resize(1600, 1200, { fit: 'contain', background: { r: 236, g: 238, b: 241, alpha: 1 } })
    .webp({ quality: 84 })
    .toFile(outPath);
  return { status: 'converted', outPath };
}

async function runPool(items, concurrency, worker) {
  let idx = 0;
  let done = 0;
  const results = new Array(items.length);
  const runners = Array.from({ length: concurrency }, async () => {
    while (true) {
      const i = idx++;
      if (i >= items.length) break;
      results[i] = await worker(items[i], i);
      done++;
      if (done % 50 === 0 || done === items.length) {
        process.stdout.write(`  progress: ${done}/${items.length}\n`);
      }
    }
  });
  await Promise.all(runners);
  return results;
}

async function main() {
  const started = Date.now();
  const vehicles = loadFleet();
  console.log(`Loaded ${vehicles.length} vehicles.`);

  // --- PART B: Convert all existing .jpg files in media/cars/<slug>/ to .webp ---
  console.log('\n[1/2] Converting existing real .jpg photos to 1600x1200 .webp...');
  const jpgFiles = [];
  for (const v of vehicles) {
    const dir = path.join(MEDIA_CARS, v.slug);
    if (!fs.existsSync(dir)) continue;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.isFile() && /\.jpe?g$/i.test(entry.name)) {
        jpgFiles.push(path.join(dir, entry.name));
      }
    }
  }
  console.log(`  Found ${jpgFiles.length} existing .jpg files.`);
  const jpgResults = await runPool(jpgFiles, CONCURRENCY, (f) => convertExistingJpgToWebp(f));
  const convertedCount = jpgResults.filter((r) => r.status === 'converted').length;
  const jpgSkippedCount = jpgResults.filter((r) => r.status === 'skipped').length;
  console.log(`  Converted: ${convertedCount}, skipped existing: ${jpgSkippedCount}`);

  // --- PART A: Generate all 326 x 8 = 2,608 WebP view sets in illustrative/ ---
  console.log('\n[2/2] Building 8-view WebP sets (master + 960x720 + 480x360) for all 326 vehicles...');
  let preserved = 0;
  let composited = 0;
  let generatedCards = 0;

  const queueItems = {};

  await runPool(vehicles, CONCURRENCY, async (v) => {
    const carDir = path.join(MEDIA_CARS, v.slug);
    const outDir = path.join(carDir, 'illustrative');
    fs.mkdirSync(outDir, { recursive: true });

    const viewStatus = {};
    for (const view of VIEWS) {
      const masterPath = path.join(outDir, `${view.key}.webp`);
      if (fs.existsSync(masterPath) && fs.statSync(masterPath).size > 1024) {
        // Ensure derivatives exist if master already exists
        let derivMissing = false;
        for (const d of DERIVATIVES) {
          if (d.suffix && !fs.existsSync(path.join(outDir, `${view.key}${d.suffix}.webp`))) {
            derivMissing = true;
          }
        }
        if (derivMissing) {
          const buf = fs.readFileSync(masterPath);
          for (const d of DERIVATIVES) {
            if (!d.suffix) continue;
            const p = path.join(outDir, `${view.key}${d.suffix}.webp`);
            if (!fs.existsSync(p)) {
              await sharp(buf).resize(d.width, d.height, { fit: 'cover' }).webp({ quality: d.quality }).toFile(p);
            }
          }
        }
        preserved++;
        viewStatus[view.key] = 'preserved';
        continue;
      }

      // Look for an existing real photo matching this view
      let srcPhoto = null;
      for (const candidate of view.sourceFile) {
        const p = path.join(carDir, candidate);
        if (fs.existsSync(p) && fs.statSync(p).size > 1024) {
          srcPhoto = p;
          break;
        }
      }

      if (srcPhoto) {
        const buf = await renderCompositeFromRealPhoto(v, view, srcPhoto);
        await writeWithDerivatives(buf, outDir, view.key);
        composited++;
        viewStatus[view.key] = `composited:${path.basename(srcPhoto)}`;
      } else {
        const buf = await renderCardBuffer(v, view);
        await writeWithDerivatives(buf, outDir, view.key);
        generatedCards++;
        viewStatus[view.key] = 'illustrative-card';
      }
    }

    queueItems[v.slug] = {
      slug: v.slug,
      status: 'complete',
      attempts: 1,
      views: viewStatus,
      reference: `media/cars/${v.slug}/illustrative/01-hero.webp`,
      assumptions: [
        'Generated programmatic WebP cards for missing studio angles',
        `paint hex: ${v.factoryColorHex || 'default'}`
      ],
      error: null,
      updatedAt: new Date().toISOString()
    };
  });

  // Update data/media-image-queue.json atomically
  const queueData = {
    version: 2,
    scope: { vehicles: vehicles.length, viewsPerVehicle: VIEWS.length, expectedMasters: vehicles.length * VIEWS.length },
    summary: {
      completeVehicles: vehicles.length,
      preservedViews: preserved,
      compositedRealViews: composited,
      generatedCardViews: generatedCards,
      convertedSourceJpgs: convertedCount
    },
    updatedAt: new Date().toISOString(),
    vehicles: queueItems
  };
  const tmpQueue = `${QUEUE_PATH}.${process.pid}.tmp`;
  fs.writeFileSync(tmpQueue, JSON.stringify(queueData, null, 2) + '\n', 'utf8');
  fs.renameSync(tmpQueue, QUEUE_PATH);

  const elapsed = ((Date.now() - started) / 1000).toFixed(1);
  console.log(`\nDONE in ${elapsed}s!`);
  console.log(`  Converted real .jpg -> .webp: ${convertedCount} (skipped ${jpgSkippedCount})`);
  console.log(`  8-view masters total: ${preserved + composited + generatedCards}`);
  console.log(`    - preserved existing WebP: ${preserved}`);
  console.log(`    - composited real photos:  ${composited}`);
  console.log(`    - generated studio cards:  ${generatedCards}`);
}

main().catch((err) => {
  console.error('BUILD-WEBP-MEDIA FAILED:', err);
  process.exit(1);
});
