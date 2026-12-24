import fs from 'node:fs/promises';
import path from 'node:path';
import { MEDIA_FILE, ROOT, args, flag, loadFleet, readJson, writeJson } from './media-utils.mjs';

const options = args();
const fleet = await loadFleet();
const media = await readJson(MEDIA_FILE, { vehicles:{} });
const flagships = flag(options,'flagships-only');
const selected = flagships ? [...new Map(fleet.map((vehicle) => [vehicle.region, fleet.find((item) => item.region === vehicle.region)])).values()] : fleet;
const outputDir = path.resolve(ROOT, String(options.out || 'data/video-jobs'));
const jobs = [];

for (const vehicle of selected) {
  const hero = media.vehicles?.[vehicle.slug]?.angles?.hero_34;
  if (!hero?.src || !hero.local || !hero.src.startsWith('/public/media/')) continue;
  const source = path.join(ROOT, hero.src.slice(1).replaceAll('/',path.sep));
  try { await fs.access(source); } catch { continue; }
  await fs.mkdir(path.join(outputDir,'images'), { recursive:true });
  const imageName = `${vehicle.region}-${vehicle.slug}${path.extname(source)}`;
  await fs.copyFile(source, path.join(outputDir,'images',imageName));
  const condition = vehicle.scenes[0];
  for (const time of ['day','night']) {
    const prompt = `Animate the supplied ${vehicle.make} ${vehicle.model} reference photograph as a short, restrained automotive tracking shot. Keep the same vehicle design, proportions, color, camera side and identity throughout. The vehicle drives on a ${condition.replaceAll('_',' ')} road in ${time === 'day' ? 'clear natural daylight' : 'night with practical road lighting'}. Realistic suspension and wheel rotation, smooth camera movement, no text, no logos added, no scene cuts, no other terrain.`;
    jobs.push({ id:`${vehicle.region}/${vehicle.slug}/${condition}-${time}`, region:vehicle.region, slug:vehicle.slug, make:vehicle.make, model:vehicle.model, condition, time, inputImage:`images/${imageName}`, prompt, output:`${vehicle.region}/${vehicle.slug}/videos/${condition}-${time}.mp4` });
  }
}

const result = { schemaVersion:1, generatedAt:new Date().toISOString(), sourceCount:jobs.length / 2, jobs };
if(!jobs.length) {
  console.log('No video jobs exported: no verified local hero photos are available. No empty jobs file was written.');
} else {
  const jobsFile=path.join(outputDir,'jobs.json');
  await writeJson(jobsFile,result);
  console.log(`Exported ${jobs.length} video jobs from ${result.sourceCount} vehicles to ${path.relative(ROOT,jobsFile)}.`);
  console.log('Upload the whole output folder as a Kaggle Dataset; it includes only already ingested, licensed local hero photos.');
}
