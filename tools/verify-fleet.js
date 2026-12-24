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

const requiredCss = fs.readFileSync(path.join(__dirname,'..','css','design-system.css'),'utf8');
if (!requiredCss.includes('--color-ice-white: #F4F7FA')) throw new Error('Missing Ice White token');
if (!requiredCss.includes('--color-graphite: #1E232A')) throw new Error('Missing Graphite token');
if (!requiredCss.includes('--color-electric-cyan: #00C8F0')) throw new Error('Missing Electric Cyan token');

console.log(`FLEET_VERIFIED: ${all.length} unique vehicles across ${Object.keys(expected).length} regions`);
console.log(`SCENES_VERIFIED: ${all.filter((v)=>v.scenes.length).length}/${all.length}`);
console.log(`PARTS_PRESERVED: ${originalParts.length} original parts`);
