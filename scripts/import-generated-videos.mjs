import { execFileSync } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { MEDIA_FILE, ROOT, args, loadFleet, readJson, writeJson } from './media-utils.mjs';

const options = args();
const input = options.input;
if (!input) throw new Error('Usage: node scripts/import-generated-videos.mjs --input=generated-videos.zip');
const zipPath = path.resolve(ROOT,String(input));
const fleet = await loadFleet();
const bySlug = new Map(fleet.map((vehicle) => [vehicle.slug,vehicle]));
const temp = await fs.mkdtemp(path.join(os.tmpdir(),'project-car-yard-videos-'));
try {
  const entries = execFileSync('tar',['-tf',zipPath],{encoding:'utf8'}).split(/\r?\n/).filter(Boolean);
  for (const entry of entries) {
    const normalized = entry.replaceAll('\\','/');
    if (path.posix.isAbsolute(normalized) || /^[A-Za-z]:/.test(normalized) || normalized.split('/').some((part) => part === '..')) throw new Error(`Unsafe ZIP entry: ${entry}`);
  }
  execFileSync('tar',['-xf',zipPath,'-C',temp],{stdio:'inherit'});
  const provenanceFile=path.join(temp,'model-provenance.json');
  let provenance;
  try { provenance=JSON.parse(await fs.readFile(provenanceFile,'utf8')); }
  catch { throw new Error('The ZIP must include model-provenance.json exported by the Project Car Yard notebook.'); }
  for(const key of ['model','license','author','sourceUrl']) if(typeof provenance[key]!=='string'||!provenance[key].trim()) throw new Error(`model-provenance.json is missing ${key}.`);
  if(!/^https:\/\//.test(provenance.sourceUrl)) throw new Error('Model provenance sourceUrl must use HTTPS.');
  const manifest = await readJson(MEDIA_FILE,{ schemaVersion:1,vehicles:{},updatedAt:null });
  const sharp = await import('sharp').then((module) => module.default).catch(() => null);
  const ffmpeg = await new Promise((resolve) => {
    try { execFileSync('ffmpeg',['-version'],{stdio:'ignore'}); resolve('ffmpeg'); }
    catch { resolve(null); }
  });
  let imported = 0;
  for (const entry of entries) {
    if (!/\.mp4$/i.test(entry)) continue;
    const normalized = entry.replaceAll('\\','/');
    const match = normalized.match(/^([^/]+)\/([^/]+)\/videos\/([^/]+)-(day|night)\.mp4$/i);
    if (!match) continue;
    const [,region,slug,condition,time] = match;
    const vehicle = bySlug.get(slug);
    if (!vehicle || vehicle.region !== region || !vehicle.scenes.includes(condition)) continue;
    const source = path.join(temp,...normalized.split('/'));
    const relative = `public/media/cars/${region}/${slug}/videos/${condition}-${time}.mp4`;
    const target = path.join(ROOT,relative);
    await fs.mkdir(path.dirname(target),{recursive:true});
    if (ffmpeg) {
      const staged = `${target}.staged.mp4`;
      execFileSync('ffmpeg',['-y','-i',source,'-an','-c:v','libx264','-preset','veryfast','-crf','26','-movflags','+faststart','-vf','scale=w=1280:h=-2:force_original_aspect_ratio=decrease',staged],{stdio:'ignore'});
      await fs.rename(staged,target);
    } else await fs.copyFile(source,target);
    let poster = null;
    if (ffmpeg) {
      const posterRel = `public/media/cars/${region}/${slug}/videos/poster-${condition}-${time}.jpg`;
      execFileSync('ffmpeg',['-y','-ss','1','-i',target,'-frames:v','1','-q:v','3',path.join(ROOT,posterRel)],{stdio:'ignore'});
      poster = `/${posterRel}`;
      if(sharp){
        const posterWebpRel=posterRel.replace(/\.jpg$/i,'.webp');
        await sharp(path.join(ROOT,posterRel)).webp({quality:80,effort:4}).toFile(path.join(ROOT,posterWebpRel));
        await fs.rm(path.join(ROOT,posterRel),{force:true});
        poster=`/${posterWebpRel}`;
      }
    }
    manifest.vehicles[slug] ||= { angles:{} };
    manifest.vehicles[slug].videos ||= {};
    manifest.vehicles[slug].videos[`${condition}_${time}`] = { src:`/${relative}`, poster, source:'Local open-weights model', author:provenance.author, license:provenance.license, sourceUrl:provenance.sourceUrl, attributionText:`Generated with ${provenance.model || provenance.author} (${provenance.license})`, durationSec:null, local:true };
    manifest.vehicles[slug].updatedAt = new Date().toISOString();
    imported++;
  }
  if(imported){
    const allSlugs=new Set(fleet.map((vehicle)=>vehicle.slug));
    const vehicles=[...allSlugs].map((slug)=>manifest.vehicles[slug]).filter(Boolean);
    const heroMatched=vehicles.filter((item)=>item.heroImage).length;
    manifest.updatedAt = new Date().toISOString();
    manifest.coverage = { heroMatched, withThreeAngles:vehicles.filter((item) => Object.keys(item.angles || {}).length >= 3).length, skipped:fleet.length-heroMatched };
    await writeJson(MEDIA_FILE,manifest);
  }
  console.log(`Imported ${imported} clips. ffmpeg ${ffmpeg ? 'optimized videos and extracted posters' : 'not found; source MP4 files were preserved and poster remains null'}.`);
} finally {
  await fs.rm(temp,{recursive:true,force:true});
}
