#!/usr/bin/env node
/**
 * Import unique missing make/model cars from data/motifiti-discovery.json
 * into src/data/cars/<region>.js, data/media-manifest.json, and
 * src/lib/media-manifest.js (preserving all existing 326 vehicles & povs).
 *
 * Usage:
 *   node scripts/import-motifiti-cars.mjs --dry-run
 *   node scripts/import-motifiti-cars.mjs
 */

import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const ROOT = process.cwd();
const DRY_RUN = process.argv.includes('--dry-run');

const REGION_FILES = [
  'germany', 'usa', 'japan', 'china', 'europe', 'south-korea',
  'india', 'australia', 'africa', 'south-america', 'eurasia', 'middle-east-sea'
];

const MAKE_TO_REGION = {
  audi: ['germany', 'Germany'],
  bmw: ['germany', 'Germany'],
  'mercedes-benz': ['germany', 'Germany'],
  porsche: ['germany', 'Germany'],
  volkswagen: ['germany', 'Germany'],
  ford: ['usa', 'USA'],
  jeep: ['usa', 'USA'],
  daihatsu: ['japan', 'Japan'],
  honda: ['japan', 'Japan'],
  isuzu: ['japan', 'Japan'],
  lexus: ['japan', 'Japan'],
  mazda: ['japan', 'Japan'],
  mitsubishi: ['japan', 'Japan'],
  nissan: ['japan', 'Japan'],
  subaru: ['japan', 'Japan'],
  suzuki: ['japan', 'Japan'],
  toyota: ['japan', 'Japan'],
  sinotruk: ['china', 'China'],
  bentley: ['europe', 'United Kingdom'],
  jaguar: ['europe', 'United Kingdom'],
  'land-rover': ['europe', 'United Kingdom'],
  mini: ['europe', 'United Kingdom'],
  lamborghini: ['europe', 'Italy'],
  peugeot: ['europe', 'France'],
  renault: ['europe', 'France'],
  volvo: ['europe', 'Sweden'],
  hyundai: ['south-korea', 'South Korea'],
  kia: ['south-korea', 'South Korea'],
  tata: ['india', 'India']
};

const MAKE_DISPLAY = {
  audi: 'Audi',
  bentley: 'Bentley',
  bmw: 'BMW',
  daihatsu: 'Daihatsu',
  ford: 'Ford',
  honda: 'Honda',
  hyundai: 'Hyundai',
  isuzu: 'Isuzu',
  jaguar: 'Jaguar',
  jeep: 'Jeep',
  kia: 'Kia',
  lamborghini: 'Lamborghini',
  'land-rover': 'Land Rover',
  lexus: 'Lexus',
  mazda: 'Mazda',
  'mercedes-benz': 'Mercedes-Benz',
  mini: 'Mini',
  mitsubishi: 'Mitsubishi',
  nissan: 'Nissan',
  peugeot: 'Peugeot',
  porsche: 'Porsche',
  renault: 'Renault',
  sinotruk: 'Sinotruk',
  subaru: 'Subaru',
  suzuki: 'Suzuki',
  tata: 'Tata',
  toyota: 'Toyota',
  volkswagen: 'Volkswagen',
  volvo: 'Volvo'
};

const COLOR_HEX = {
  silver: '#B8C0CC',
  grey: '#6B7280',
  gray: '#6B7280',
  charcoal: '#2F3640',
  gunmetal: '#3A424E',
  black: '#1A1E24',
  white: '#F4F7FA',
  pearl: '#EEF2F6',
  red: '#C8102E',
  maroon: '#7A1C24',
  wine: '#72202E',
  blue: '#1E4E8C',
  green: '#1F8A5B',
  gold: '#C99A2E',
  brown: '#6E4730',
  bronze: '#8B5A2B',
  beige: '#C8B99B',
  orange: '#D96B27',
  yellow: '#E0B422'
};

function slugify(str) {
  return String(str)
    .replace(/½/g, '-1-2')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-{2,}/g, '-');
}

function norm(str) {
  return String(str || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function loadFleet() {
  const sandbox = { window: {}, console };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  for (const r of REGION_FILES) {
    vm.runInContext(fs.readFileSync(path.join(ROOT, 'src/data/cars', `${r}.js`), 'utf8'), sandbox);
  }
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'src/data/cars/index.js'), 'utf8'), sandbox);
  return sandbox.window.NyumbaFleet.vehicles;
}

function inferClassAndSpecs(makeSlug, model, card) {
  const text = `${model} ${card.heading} ${(card.specs || []).join(' ')}`.toLowerCase();

  // Vehicle class & silhouette
  let vehicleClass = 'sedan';
  let silhouette = 'sedan';
  let seats = 5;

  if (/\b(howo|tipper|truck|lorry|fh|fm|actros|canter|elf|dyna|frr|fsr|fvr|npr|nqr|nmr)\b/.test(text)) {
    vehicleClass = 'lorry_truck';
    silhouette = 'lorry_truck';
    seats = 3;
  } else if (/\b(hiace|coaster|caravan|urvan|nv200|nv350|serena|voxy|noah|esquire|alphard|vellfire|stepwgn|delica|rosa|bus|van)\b/.test(text)) {
    vehicleClass = 'bus_coach';
    silhouette = 'bus_coach';
    seats = 8;
  } else if (/\b(hilux|ranger|d-max|dmax|l200|triton|navara|amarok|np300|hardbody|bt-50|tundra|tacoma|pickup|double cab|single cab)\b/.test(text)) {
    vehicleClass = 'pickup';
    silhouette = 'pickup';
    seats = 5;
  } else if (/\b(prado|land cruiser|harrier|rav4|vanguard|forester|x-trail|xtrail|outback|cr-v|crv|cx-5|cx-3|cx5|rx|nx|lx|gle|gls|glc|gla|glb|ml|g-class|x1|x3|x5|x6|x7|q3|q5|q7|q8|touareg|tiguan|cayenne|macan|range rover|discovery|defender|freelander|evoque|velar|pajero|outlander|rVR|asx|eclipse cross|wrangler|grand cherokee|compass|cherokee|xc40|xc60|xc90|sorrento|sorento|sportage|tucson|santa fe|jimny|vitara|escudo|terios|rush|fortuner|everest|f-pace|e-pace|bentayga|urus|kicks|juke|dualis|qashqai|murano|patrol|safari|vezel|hr-v|cx-8|cx-30|koleos|kadjar|captur|duster|5008|3008|2008|t-cross|t-roc|taos|ch-r|c-hr|cross|kluger|highlander|4runner|fj cruiser)\b/.test(text)) {
    vehicleClass = 'suv_offroad';
    silhouette = 'suv_offroad';
    seats = /\b(7|q7|xc90|prado|land cruiser|pajero|fortuner|outlander|x5|gls|gle|discovery)\b/.test(text) ? 7 : 5;
  } else if (/\b(vitz|fit|demio|swift|alto|mira|move|tanto|note|march|micra|passo|boon|ist|ractis|aqua|prius|polo|golf|a1|a3|1 series|116i|118i|120i|cooper|hatch|yaris|jazz|brio|spark|picanto|i10|i20|ignis|baleno|spacia|hustler|cast|thor|tank|roomy|pixis|wagon r|lapin|every|clipper|sienta|freed|cube|tiida|wingroad|probox|succeed|fielder|ad van)\b/.test(text)) {
    vehicleClass = 'hatch';
    silhouette = 'sedan';
    seats = 5;
  } else if (/\b(s-class|s350|s400|s500|s550|7 series|730|740|750|a8|ls|crown|fuga|cima|flying spur|continental|bentayga|phantom|ghost|xj|panamera)\b/.test(text)) {
    vehicleClass = 'luxury';
    silhouette = 'sedan';
    seats = 5;
  } else if (/\b(urus|huracan|aventador|gallardo|911|cayman|boxster|r8|gt-r|gtr|nsx|supra|z4|sl|slk|tt|brz|86|rx-8|miata|mx-5|m3|m4|m5|c63|e63|rs)\b/.test(text)) {
    vehicleClass = 'supercar';
    silhouette = 'supercar';
    seats = 2;
  }

  // Powertrain & fuel
  const isEv = /\b(ev|electric|i3|leaf|ioniq|taycan|model 3|model s|model x|model y|e-tron)\b/.test(text);
  const isHybrid = /\b(hybrid|e-power|epower|phev|450h|300h|200h|aqua|prius)\b/.test(text);
  const isDiesel = /\bdiesel\b/.test(text);
  const powertrain = isEv ? 'EV' : isHybrid ? 'Hybrid' : (isDiesel && (vehicleClass === 'lorry_truck' || vehicleClass === 'bus_coach' || vehicleClass === 'pickup' || /\b(3000cc|2800cc|3200cc|4200cc|4500cc)\b/.test(text))) ? 'Diesel Heavy' : 'ICE';

  // Drivetrain
  let drivetrain = 'FWD';
  if (/\b(4wd|4x4)\b/.test(text) || vehicleClass === 'pickup') drivetrain = '4WD';
  else if (/\b(awd|quattro|xdrive|4matic|all4|symmetrical|s-awd|e-four)\b/.test(text) || vehicleClass === 'suv_offroad') drivetrain = 'AWD';
  else if (['bmw', 'mercedes-benz', 'jaguar', 'lexus', 'porsche'].includes(makeSlug) || vehicleClass === 'supercar' || vehicleClass === 'lorry_truck' || vehicleClass === 'bus_coach') drivetrain = 'RWD';

  // Engine cc
  const ccMatch = text.match(/(\d{3,4})\s*cc/);
  let engine = '';
  let power = '';
  if (isEv) {
    engine = 'Electric drive motor';
    power = '150 hp';
  } else if (ccMatch) {
    const cc = Number(ccMatch[1]);
    const liters = (cc / 1000).toFixed(1);
    const fuelWord = isHybrid ? 'hybrid' : (isDiesel ? 'turbo diesel' : 'petrol');
    engine = `${liters}L ${fuelWord}`;
    const hp = Math.max(65, Math.min(620, Math.round(cc * (isDiesel ? 0.062 : 0.075))));
    power = `${hp} hp`;
  } else {
    engine = isDiesel ? '2.5L turbo diesel' : (isHybrid ? '1.8L hybrid' : '2.0L petrol');
    power = isDiesel ? '160 hp' : '150 hp';
  }

  // Transmission
  const transmission = /\b(manual|mt)\b/.test(text) ? '5-speed manual' : (isEv ? 'Single-speed' : 'Automatic');

  // Color
  let colorHex = '#4B5563';
  for (const [cName, hex] of Object.entries(COLOR_HEX)) {
    if (new RegExp(`\\b${cName}\\b`, 'i').test(card.heading)) {
      colorHex = hex;
      break;
    }
  }

  return { vehicleClass, silhouette, powertrain, drivetrain, colorHex, engine, power, transmission, seats };
}

function cleanModelName(makeSlug, heading) {
  const m = heading.match(/^(\d{4})\s+(.+)$/);
  if (!m) return null;
  const year = Number(m[1]);
  if (year < 1950 || year > 2027) return null;

  let rest = m[2].trim();
  // Strip emoji/symbol blocks and everything after them
  rest = rest.replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u25A0-\u25FF].*$/u, '').trim();
  // Strip trailing "in Kenya", "for sale", "available", "new shape", "local", "import"
  rest = rest.replace(/\s+\b(in kenya|for sale|available|locally used|foreign used|fresh import|duty paid)\b.*$/i, '').trim();

  const makeName = MAKE_DISPLAY[makeSlug];
  const reMake = new RegExp(`^${makeName.replace(/[- ]/g, '[- ]')}\\s+`, 'i');
  rest = rest.replace(reMake, '').trim();
  rest = rest.replace(/^(Mercedes|VW|Landrover)\s+/i, '').trim();

  // Strip trailing noise/color/spec tokens repeatedly
  const colorWords = Object.keys(COLOR_HEX).join('|');
  for (let i = 0; i < 3; i++) {
    rest = rest
      .replace(new RegExp(`\\s+(?:${colorWords}|year|grade|clean|mint|edition|spec|package|pack)$`, 'i'), '')
      .replace(/\s+\d{3,4}cc$/i, '')
      .replace(/\s+\d\.\dL?$/i, '')
      .trim();
  }

  if (!rest || rest.length < 2 || rest.length > 42) return null;
  return { year, model: rest };
}

function main() {
  const existing = loadFleet();
  const existingSlugs = new Set(existing.map((v) => v.slug));
  const existingKeys = new Set(
    existing.map((v) => `${norm(v.make)}::${norm(v.model.replace(/\([^)]*\)/g, ''))}`)
  );

  const discovery = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/motifiti-discovery.json'), 'utf8'));
  const byRegionAdditions = {};
  for (const r of REGION_FILES) byRegionAdditions[r] = [];

  const seenNewKeys = new Set();
  const newVehiclesMeta = [];

  for (const card of discovery.cards) {
    const makeSlug = card.makeSlug;
    if (!MAKE_TO_REGION[makeSlug]) continue;
    const parsed = cleanModelName(makeSlug, card.heading);
    if (!parsed) continue;

    const makeDisplay = MAKE_DISPLAY[makeSlug];
    // Canonicalize model key (strip trim words like S-Line, 1.4L, 2.0L, AWD, 4WD for deduplication)
    const baseModel = parsed.model
      .replace(/\b\d+\.\d+L?\b/gi, '')
      .replace(/\b(S-Line|S Line|AMG Line|M Sport|R-Design|Limited|Premium|Executive|Base|Standard|2WD|4WD|AWD|Quattro|XDrive\w*|4Matic)\b/gi, '')
      .replace(/\s+/g, ' ')
      .trim() || parsed.model;

    const key = `${norm(makeDisplay)}::${norm(baseModel)}`;
    if (existingKeys.has(key) || seenNewKeys.has(key)) continue;

    // Also skip if baseModel matches start of an existing model of same make (e.g. "Corolla" vs "Corolla Sedan")
    const fuzzyDup = existing.some((v) => {
      if (norm(v.make) !== norm(makeDisplay)) return false;
      const em = norm(v.model.replace(/\([^)]*\)/g, ''));
      const bm = norm(baseModel);
      return em === bm || em.startsWith(bm + ' ') || bm.startsWith(em + ' ');
    });
    if (fuzzyDup) continue;

    let slug = slugify(`${makeDisplay}-${baseModel}`);
    if (existingSlugs.has(slug)) {
      slug = slugify(`${makeDisplay}-${baseModel}-${parsed.year}`);
    }
    if (existingSlugs.has(slug)) continue;

    seenNewKeys.add(key);
    existingSlugs.add(slug);

    const [region, country] = MAKE_TO_REGION[makeSlug];
    const inferred = inferClassAndSpecs(makeSlug, baseModel, card);
    const priceNote = card.price ? ` Listed in Kenya around ${card.price}.` : '';
    const summary = `The ${parsed.year} ${makeDisplay} ${baseModel}: ${inferred.engine} (${inferred.power}), ${inferred.transmission.toLowerCase()} with ${inferred.drivetrain}.${priceNote}`;

    const tuple = [
      makeDisplay,
      baseModel,
      String(parsed.year),
      parsed.year,
      inferred.vehicleClass,
      inferred.silhouette,
      inferred.powertrain,
      inferred.drivetrain,
      inferred.colorHex,
      country,
      summary,
      inferred.engine,
      inferred.power,
      inferred.transmission,
      inferred.seats
    ];

    byRegionAdditions[region].push(tuple);
    newVehiclesMeta.push({ slug, make: makeDisplay, model: baseModel, year: parsed.year, region, card });
  }

  console.log(`Existing vehicles: ${existing.length}`);
  console.log(`New unique Motifiti vehicles to add: ${newVehiclesMeta.length}`);
  for (const r of REGION_FILES) {
    if (byRegionAdditions[r].length) {
      console.log(`  ${r}: +${byRegionAdditions[r].length}`);
    }
  }
  console.log('Sample 15:', newVehiclesMeta.slice(0, 15).map((x) => `${x.year} ${x.make} ${x.model} (${x.region})`));

  if (DRY_RUN) {
    console.log('\nDry run complete (no files modified).');
    return;
  }

  // 1. Append tuples to each src/data/cars/<region>.js
  for (const r of REGION_FILES) {
    const adds = byRegionAdditions[r];
    if (!adds.length) continue;
    const filePath = path.join(ROOT, 'src/data/cars', `${r}.js`);
    let src = fs.readFileSync(filePath, 'utf8');
    const closeIdx = src.lastIndexOf('];');
    if (closeIdx === -1) throw new Error(`Cannot find closing ]; in ${filePath}`);
    const before = src.slice(0, closeIdx).replace(/\s+$/, '');
    const after = src.slice(closeIdx);
    const lines = adds.map((t) => '        ' + JSON.stringify(t)).join(',\n');
    const needsComma = !before.endsWith('[');
    const updated = `${before}${needsComma ? ',' : ''}\n${lines}\n    ${after}`;
    fs.writeFileSync(filePath, updated, 'utf8');
  }

  // 2. Preserve existing povs from src/lib/media-manifest.js before regenerating
  const regSandbox = { window: {}, console };
  regSandbox.window = regSandbox;
  vm.createContext(regSandbox);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'src/lib/media-manifest.js'), 'utf8'), regSandbox);
  const oldVehicles = (regSandbox.window.NyumbaMedia && regSandbox.window.NyumbaMedia.registry && regSandbox.window.NyumbaMedia.registry.vehicles) || {};

  const manifestPath = path.join(ROOT, 'data/media-manifest.json');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  manifest.vehicles = manifest.vehicles || {};

  // Restore any povs that existed in media-manifest.js
  for (const [slug, entry] of Object.entries(oldVehicles)) {
    if (entry && entry.povs && Object.keys(entry.povs).length && manifest.vehicles[slug]) {
      manifest.vehicles[slug].povs = entry.povs;
    }
  }

  // Add Motifiti image references for new vehicles
  let addedMedia = 0;
  for (const item of newVehiclesMeta) {
    const hero = item.card.image || item.card.thumb || null;
    const thumb = item.card.thumb || item.card.image || null;
    if (!hero && !thumb) continue;
    manifest.vehicles[item.slug] = {
      heroImage: hero,
      thumbImage: thumb,
      angles: {},
      povs: {},
      videos: {},
      model3dUrl: null,
      license: 'External dealer listing reference (Motifiti)',
      credit: 'Motifiti Kenya',
      source: `https://motifiti.co.ke${item.card.href}`,
      matchedTitle: `${item.year} ${item.make} ${item.model}`
    };
    addedMedia++;
  }
  manifest.updatedAt = new Date().toISOString();
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n', 'utf8');

  // 3. Regenerate src/lib/media-manifest.js cleanly
  const registry = {
    vehicles: manifest.vehicles,
    terrain: manifest.terrain || {},
    updatedAt: manifest.updatedAt
  };
  const jsBody = `/* Project Car Yard — media manifest registry (GENERATED from\n * data/media-manifest.json — do not edit by hand).\n * Every populated slot carries its own license, credit and source.\n * Empty slots fall back to procedural Canvas scenes.\n */\n(function () {\n    'use strict';\n\n    var EMPTY = {\n        heroImage: null,\n        thumbImage: null,\n        angles: {},\n        povs: {},\n        videos: {},\n        model3dUrl: null,\n        license: null,\n        credit: null,\n        source: null\n    };\n\n    var registry = ${JSON.stringify(registry, null, 4)};\n\n    function getVehicleMedia(vehicle) {\n        if (!vehicle) return EMPTY;\n        var entry = registry.vehicles[vehicle.slug];\n        if (!entry) return EMPTY;\n        return {\n            heroImage: entry.heroImage || null,\n            thumbImage: entry.thumbImage || null,\n            angles: entry.angles || {},\n            povs: entry.povs || {},\n            videos: entry.videos || {},\n            model3dUrl: entry.model3dUrl || null,\n            license: entry.license || null,\n            credit: entry.credit || null,\n            source: entry.source || null\n        };\n    }\n\n    function getTerrainMedia(condition, timeOfDay) {\n        var key = condition + ':' + timeOfDay;\n        return registry.terrain[key] || null;\n    }\n\n    function hasPhoto(vehicle) {\n        var media = getVehicleMedia(vehicle);\n        return Boolean(media.heroImage || media.thumbImage);\n    }\n\n    function hasVideo(vehicle) {\n        var media = getVehicleMedia(vehicle);\n        return Object.keys(media.videos || {}).length > 0;\n    }\n\n    function creditText(vehicle) {\n        var media = getVehicleMedia(vehicle);\n        if (!media.credit) return '';\n        return media.credit + (media.license ? ' \\u00b7 ' + media.license : '');\n    }\n\n    window.NyumbaMedia = {\n        registry: registry,\n        getVehicleMedia: getVehicleMedia,\n        getTerrainMedia: getTerrainMedia,\n        hasPhoto: hasPhoto,\n        hasVideo: hasVideo,\n        creditText: creditText,\n        verifiedPhotoCount: function () {\n            return Object.keys(registry.vehicles).filter(function (slug) {\n                var entry = registry.vehicles[slug];\n                return entry && (entry.heroImage || entry.thumbImage);\n            }).length;\n        }\n    };\n})();\n`;
  fs.writeFileSync(path.join(ROOT, 'src/lib/media-manifest.js'), jsBody, 'utf8');

  // 4. Compute exact new totals & update tools/verify-fleet.js + test/fleet.test.js
  const updatedFleet = loadFleet();
  const regionCounts = {};
  for (const r of REGION_FILES) {
    regionCounts[r] = updatedFleet.filter((v) => v.region === r).length;
  }

  let verifySrc = fs.readFileSync(path.join(ROOT, 'tools/verify-fleet.js'), 'utf8');
  verifySrc = verifySrc.replace(/const EXPECTED = \{[^}]+\};/, `const EXPECTED = ${JSON.stringify(regionCounts)};`);
  verifySrc = verifySrc.replace(/vehicles\.length === \d+/, `vehicles.length === ${updatedFleet.length}`);
  verifySrc = verifySrc.replace(/expected \d+ vehicles/, `expected ${updatedFleet.length} vehicles`);
  fs.writeFileSync(path.join(ROOT, 'tools/verify-fleet.js'), verifySrc, 'utf8');

  let testSrc = fs.readFileSync(path.join(ROOT, 'test/fleet.test.js'), 'utf8');
  testSrc = testSrc.replace(/test\('fleet has \d+ unique vehicles'/, `test('fleet has ${updatedFleet.length} unique vehicles'`);
  testSrc = testSrc.replace(/assert\.equal\(F\.vehicles\.length, \d+\);/, `assert.equal(F.vehicles.length, ${updatedFleet.length});`);
  testSrc = testSrc.replace(/assert\.equal\(new Set\(F\.vehicles\.map\(\(v\) => v\.slug\)\)\.size, \d+\);/, `assert.equal(new Set(F.vehicles.map((v) => v.slug)).size, ${updatedFleet.length});`);
  testSrc = testSrc.replace(/assert\.equal\(new Set\(F\.vehicles\.map\(\(v\) => v\.id\)\)\.size, \d+\);/, `assert.equal(new Set(F.vehicles.map((v) => v.id)).size, ${updatedFleet.length});`);
  fs.writeFileSync(path.join(ROOT, 'test/fleet.test.js'), testSrc, 'utf8');

  console.log(`\nMerged! New total fleet: ${updatedFleet.length} vehicles, added ${addedMedia} media references.`);
}

main();
