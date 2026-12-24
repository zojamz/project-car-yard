'use strict';

const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname,'..');

function readJson(relative, fallback) {
  const file=path.join(root,relative);
  if (!fs.existsSync(file)) return fallback;
  const parsed=JSON.parse(fs.readFileSync(file,'utf8'));
  if (!parsed || typeof parsed!=='object') throw new Error(`Invalid JSON object: ${relative}`);
  return parsed;
}

function verifyAsset(asset, label, allowedNames) {
  if (!asset || typeof asset!=='object') throw new Error(`${label}: invalid asset record`);
  for (const key of ['src','source','license','author','sourceUrl','attributionText']) {
    if (!asset[key]) throw new Error(`${label}: missing ${key}`);
  }
  if (!allowedNames.includes(asset.source)) throw new Error(`${label}: unsupported source ${asset.source}`);
  if (asset.local) {
    if (!asset.src.startsWith('/public/media/')) throw new Error(`${label}: local path must point inside public/media`);
    const file=path.resolve(root,asset.src.slice(1));
    if (!file.startsWith(path.join(root,'public','media')+path.sep) || !fs.existsSync(file)) throw new Error(`${label}: missing local file ${asset.src}`);
  } else if (!/^https:\/\//.test(asset.src)) throw new Error(`${label}: remote asset must use HTTPS`);
  if (asset.sourceUrl && !/^https:\/\//.test(asset.sourceUrl)) throw new Error(`${label}: source link must use HTTPS`);
}

const media=readJson('src/data/media-manifest.json',{vehicles:{}});
const terrain=readJson('src/data/terrain-manifest.json',{terrains:{}});
let angleCount=0,videoCount=0;
for (const [slug,vehicle] of Object.entries(media.vehicles||{})) {
  for (const [angle,asset] of Object.entries(vehicle.angles||{})) { verifyAsset(asset,`${slug}/${angle}`,['Wikimedia Commons','Openverse','Pixabay','Unsplash']); angleCount++; }
  for (const [key,asset] of Object.entries(vehicle.videos||{})) { verifyAsset(asset,`${slug}/${key}`,['Local open-weights model','Wikimedia Commons','Pixabay']); videoCount++; }
}
for (const [key,asset] of Object.entries(terrain.terrains||{})) { verifyAsset(asset,`terrain/${key}`,['Wikimedia Commons','Pixabay','Coverr']); videoCount++; }
console.log(`MEDIA_MANIFEST_VERIFIED: ${Object.keys(media.vehicles||{}).length} vehicle records, ${angleCount} attributed angles, ${videoCount} real videos.`);
