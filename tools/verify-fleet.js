'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const regionDir = path.join(__dirname, '..', 'src', 'data', 'cars');
const expected = {
  germany:26,usa:36,japan:35,china:26,europe:45,'south-korea':25,india:25,
  australia:25,africa:25,'south-america':25,eurasia:25,'middle-east-sea':25
};

const all = [];
for (const [region,count] of Object.entries(expected)) {
  const file = path.join(regionDir, `${region}.js`);
  if (!fs.existsSync(file)) throw new Error(`Missing regional registry: ${region}.js`);
  const sandbox = { window: {} };
  vm.runInNewContext(fs.readFileSync(file,'utf8'), sandbox, { filename:file });
  const records = sandbox.window.NyumbaFleetRegions?.[region];
  if (!Array.isArray(records) || records.length !== count) {
    throw new Error(`${region}: expected ${count}, found ${Array.isArray(records)?records.length:'invalid'}`);
  }
  all.push(...records);
}

const uniqueIds = new Set(all.map((vehicle)=>vehicle.id));
const uniqueSlugs = new Set(all.map((vehicle)=>vehicle.slug));
if (all.length !== 343) throw new Error(`Expected 343 vehicles, found ${all.length}`);
if (uniqueIds.size !== 343) throw new Error(`Duplicate vehicle ids: ${uniqueIds.size}`);
if (uniqueSlugs.size !== 343) throw new Error(`Duplicate vehicle slugs: ${uniqueSlugs.size}`);

for (const vehicle of all) {
  if (!Array.isArray(vehicle.scenes) || vehicle.scenes.length === 0) throw new Error(`Missing scenes: ${vehicle.id}`);
  if (!Array.isArray(vehicle.compatiblePartTags) || vehicle.compatiblePartTags.length === 0) throw new Error(`Missing compatiblePartTags: ${vehicle.id}`);
  if (!vehicle.mediaBasePath) throw new Error(`Missing mediaBasePath: ${vehicle.id}`);
}

const dataFile = path.join(__dirname,'..','js','data.js');
const dataSandbox = { window:{} };
vm.runInNewContext(fs.readFileSync(dataFile,'utf8'),dataSandbox,{filename:'js/data.js'});
const originalParts = dataSandbox.window.NyumbaData?.parts;
if (!Array.isArray(originalParts) || originalParts.length !== 22) {
  throw new Error(`Original parts array changed: expected 22, found ${Array.isArray(originalParts)?originalParts.length:'invalid'}`);
}

const fitmentSandbox = { window:{} };
vm.runInNewContext(fs.readFileSync(path.join(__dirname,'..','src','lib','fitment.js'),'utf8'),fitmentSandbox,{filename:'src/lib/fitment.js'});
const fitment = fitmentSandbox.window.NyumbaFitment;
let generatedSpareParts = 0;
let generatedAdditionals = 0;
for (const vehicle of all) {
  const parts = fitment?.matchSpareParts(vehicle);
  const additionals = fitment?.matchAdditionals(vehicle);
  if (!Array.isArray(parts) || !parts.length) throw new Error(`No generated spare parts for ${vehicle.slug}`);
  if (!Array.isArray(additionals) || !additionals.length) throw new Error(`No generated additionals for ${vehicle.slug}`);
  for (const item of [...parts,...additionals]) {
    if (!item.id || !item.name || !Array.isArray(item.compatible) || !item.compatible.includes(`${vehicle.make} ${vehicle.model}`)) {
      throw new Error(`Invalid fitment record for ${vehicle.slug}: ${item.id || '(missing id)'}`);
    }
    if (!Number.isFinite(Number(item.estimatedPrice)) || Number(item.estimatedPrice) < 0) throw new Error(`Invalid catalog estimate for ${item.id}`);
  }
  if (additionals.some((item)=>!item.sku)) throw new Error(`Generated additional is missing a SKU for ${vehicle.slug}`);
  generatedSpareParts += parts.length;
  generatedAdditionals += additionals.length;
}

const requiredCss = fs.readFileSync(path.join(__dirname,'..','css','design-system.css'),'utf8');
if (!requiredCss.includes('--color-ice-white: #F4F7FA')) throw new Error('Missing Ice White token');
if (!requiredCss.includes('--color-graphite: #1E232A')) throw new Error('Missing Graphite token');
if (!requiredCss.includes('--color-electric-cyan: #00C8F0')) throw new Error('Missing Electric Cyan token');

console.log(`FLEET_VERIFIED: ${all.length} unique vehicles across ${Object.keys(expected).length} regions`);
console.log(`SCENES_VERIFIED: ${all.filter((v)=>v.scenes.length).length}/${all.length}`);
console.log(`PARTS_PRESERVED: ${originalParts.length} original parts`);
console.log(`FITMENT_VERIFIED: ${generatedSpareParts} generated spare-part matches and ${generatedAdditionals} generated additional matches across ${all.length} vehicles`);
