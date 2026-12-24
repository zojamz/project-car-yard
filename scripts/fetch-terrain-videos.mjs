import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { ROOT, TERRAIN_FILE, acceptedLicense, args, cachedJson, cleanText, download, flag, hasCommonsContact, loadFleet, readJson, request, safeExt, saveImage, loadSharp, writeJson } from './media-utils.mjs';

const options = args();
const dryRun = flag(options, 'dry-run');
const wantedCondition = options.condition ? String(options.condition) : '';
const wantedTime = options.time ? String(options.time) : '';
const terrainNames = ['city','suburban','countryside','offroad','highway','coastal','mountain_pass','industrial_yard','wet_rain','desert_dunes','track'];
const terrainTerms = {
  city:['city','urban','street','traffic'], suburban:['suburban','suburb','residential','neighborhood'],
  countryside:['countryside','rural','country road','farmland'], offroad:['offroad','off-road','dirt road','trail','4x4'],
  highway:['highway','motorway','freeway','expressway'], coastal:['coastal','coastline','coast','seaside','beach'],
  mountain_pass:['mountain','alpine','pass'], industrial_yard:['industrial','factory','warehouse','yard'],
  wet_rain:['rain','rainy','wet road','storm'], desert_dunes:['desert','dune','sand'],
  track:['race track','racetrack','circuit','racing','motorsport']
};
if(wantedCondition&&!terrainNames.includes(wantedCondition))throw new Error(`Unsupported terrain: ${wantedCondition}. Choose: ${terrainNames.join(', ')}.`);
if(wantedTime&&!['day','night'].includes(wantedTime))throw new Error(`Unsupported time: ${wantedTime}. Choose day or night.`);
if(!process.env.PIXABAY_API_KEY?.trim())console.log('Pixabay skipped: API key is not configured.');
if(!process.env.COVERR_API_KEY?.trim())console.log('Coverr skipped: API key is not configured.');
const hasCommons=hasCommonsContact();
if(!hasCommons)console.log('Wikimedia Commons skipped: MEDIA_CONTACT_EMAIL is not configured.');
const fleet = await loadFleet();
const existing = await readJson(TERRAIN_FILE, { schemaVersion:1, terrains:{}, updatedAt:null });
existing.terrains ||= {};
const usedAssetIds=new Set(Object.values(existing.terrains).map((item)=>item.assetId&&`${item.source}:${item.assetId}`).filter(Boolean));
const usedSourceUrls=new Set(Object.values(existing.terrains).filter((item)=>item.source!=='Coverr').map((item)=>item.sourceUrl).filter(Boolean));
const pairs = terrainNames.flatMap((condition) => ['day','night'].map((time) => ({ condition, time })))
  .filter((item) => (!wantedCondition || item.condition === wantedCondition) && (!wantedTime || item.time === wantedTime))
  .slice(0, Math.max(1, Number(options.limit) || 22));
const sharp = await loadSharp();
let ffmpeg=false;
try { execFileSync('ffmpeg',['-version'],{stdio:'ignore'});ffmpeg=true; } catch {}
const providers=[['Pixabay',findPixabay],['Coverr',findCoverr]];
if(hasCommons)providers.push(['Wikimedia Commons',findCommons]);

function matchesTerrain(item,condition,time) {
  const text=cleanText([item.title,item.description,item.tags].flat().join(' ')).toLowerCase();
  if(!terrainTerms[condition].some((term)=>text.includes(term)))return false;
  const hasNightCue=/\bnight(?:time)?\b|\bafter dark\b/.test(text);
  const hasDayCue=/\bday(?:time|light)?\b|\bsun(?:ny|light)\b/.test(text);
  return !(time==='night'&&hasDayCue&&!hasNightCue)&&!(time==='day'&&hasNightCue&&!hasDayCue);
}

function validCandidate(item,condition,time) {
  let assetUrl,sourceUrl;
  try { assetUrl=new URL(item.url);sourceUrl=new URL(item.sourceUrl); }
  catch { return false; }
  const width=Number(item.width),height=Number(item.height),ratio=width/height,assetId=String(item.assetId||'').trim();
  return Boolean(assetId)&&assetUrl.protocol==='https:'&&sourceUrl.protocol==='https:'&&Number.isFinite(width)&&Number.isFinite(height)
    &&width>=640&&height>0&&ratio>=1.25&&ratio<=2.1&&matchesTerrain(item,condition,time)
    &&!usedAssetIds.has(`${item.provider}:${assetId}`)
    &&(item.provider==='Coverr'||!usedSourceUrls.has(item.sourceUrl));
}

async function findCommons(condition, time) {
  const url = new URL('https://commons.wikimedia.org/w/api.php');
  url.searchParams.set('action','query'); url.searchParams.set('generator','search'); url.searchParams.set('gsrnamespace','6');
  url.searchParams.set('gsrlimit','30'); url.searchParams.set('prop','imageinfo'); url.searchParams.set('iiprop','url|size|mime|extmetadata'); url.searchParams.set('iiurlwidth','900'); url.searchParams.set('format','json');
  url.searchParams.set('gsrsearch',`${condition.replaceAll('_',' ')} driving road ${time} dashcam video filetype:video`);
  const payload = await (await request(url)).json();
  if (payload.error) throw new Error(`Commons API ${payload.error.code || 'error'}: ${cleanText(payload.error.info || '')}`);
  for (const page of Object.values(payload.query?.pages || {})) {
    const info = page.imageinfo?.[0] || {};
    const meta = info.extmetadata || {};
    const license = cleanText(meta.LicenseShortName?.value || meta.UsageTerms?.value || '');
    const ext = safeExt(info.mime, info.url);
    if (!String(info.mime || '').startsWith('video/') || !['.mp4','.webm','.ogv'].includes(ext) || !acceptedLicense(license) || Number(info.width) < 640) continue;
    const item={ provider:'Wikimedia Commons', assetId:String(page.pageid||page.title), title:page.title, description:cleanText(meta.ImageDescription?.value||''), url:info.url, posterUrl:info.thumburl || '', mime:info.mime, width:info.width, height:info.height, license, author:cleanText(meta.Artist?.value || meta.Credit?.value || 'Author not listed'), sourceUrl:`https://commons.wikimedia.org/wiki/${encodeURIComponent(page.title.replaceAll(' ','_'))}`, attributionText:cleanText(`${meta.Artist?.value || meta.Credit?.value || 'Author not listed'} / ${license}`) };
    if(validCandidate(item,condition,time))return item;
  }
  return null;
}

async function findPixabay(condition, time) {
  if (!process.env.PIXABAY_API_KEY?.trim()) return null;
  const url = new URL('https://pixabay.com/api/videos/');
  url.searchParams.set('key',process.env.PIXABAY_API_KEY); url.searchParams.set('q',`${condition.replaceAll('_',' ')} driving road ${time}`); url.searchParams.set('per_page','20');
  const payload = await cachedJson(url, {}, 'pixabay-videos', 650);
  for(const hit of payload.hits||[]){
    if(!hit.videos?.large?.url)continue;
    const item={provider:'Pixabay',assetId:String(hit.id),title:hit.tags||'',tags:hit.tags||'',url:hit.videos.large.url,mime:'video/mp4',width:hit.videos.large.width,height:hit.videos.large.height,license:'Pixabay Content License',author:hit.user,sourceUrl:hit.pageURL,attributionText:`${hit.user} / Pixabay`};
    if(validCandidate(item,condition,time))return item;
  }
  return null;
}

async function findCoverr(condition, time) {
  if (!process.env.COVERR_API_KEY?.trim()) return null;
  const url=new URL('https://api.coverr.co/videos');
  url.searchParams.set('query',`${condition.replaceAll('_',' ')} driving ${time} road dashcam`);
  url.searchParams.set('page_size','20');url.searchParams.set('urls','true');url.searchParams.set('filter','is_premium:false,is_ai_generated:false');
  const payload=await cachedJson(url,{headers:{'x-api-key':process.env.COVERR_API_KEY.trim()}},'coverr-videos',73000);
  for(const hit of payload.hits||[]){
    if(hit.is_premium!==false||hit.is_ai_generated!==false||!hit.urls?.mp4_download)continue;
    const item={provider:'Coverr',assetId:String(hit.id),title:hit.title||'',description:hit.description||'',tags:hit.tags||[],url:hit.urls.mp4_download,posterUrl:hit.poster||hit.thumbnail||'',mime:'video/mp4',width:hit.max_width,height:hit.max_height,license:'Coverr Free Video License',author:'Coverr contributor',sourceUrl:'https://coverr.co/?utm_source=project_car_yard&utm_medium=referral&utm_campaign=api',attributionText:'Free stock video by Coverr',durationSec:Number(hit.duration)||null};
    if(validCandidate(item,condition,time))return item;
  }
  return null;
}

async function savePoster(url,key) {
  if(!url)return null;
  try {
    const image=await download(url,15*1024*1024);
    if(!image.contentType.startsWith('image/'))return null;
    const saved=await saveImage(image.buffer,`public/media/terrains/${key}-poster`,image.contentType,sharp);
    return saved.src;
  } catch { return null; }
}

for (const { condition, time } of pairs) {
  const key = `${condition}_${time}`;
  if (flag(options, 'resume') && existing.terrains[key]) { console.log(`kept ${key}`); continue; }
  if (dryRun) { console.log(`[dry-run] ${key}: optional Pixabay API, optional Coverr stock API${hasCommons?' then Wikimedia Commons':''}`); continue; }
  let item=null;
  for(const [provider,find] of providers){
    try { item=await find(condition,time); }
    catch(error){console.warn(`  ${provider}: ${error.message}`);}
    if(item)break;
  }
  if (!item) { console.log(`skipped ${key}: no verified licensed video`); continue; }
  try {
    const file = await download(item.url, 150 * 1024 * 1024);
    const ext = safeExt(file.contentType || item.mime, item.url);
    if (!['.mp4','.webm','.ogv'].includes(ext)) throw new Error(`unsupported video extension ${ext || '(none)'}`);
    const folder=path.join(ROOT,'public/media/terrains');
    await fs.mkdir(folder,{recursive:true});
    let target=path.join(folder,`${key}${ext}`);
    if(ffmpeg){
      const tempDir=await fs.mkdtemp(path.join(os.tmpdir(),'pcy-terrain-'));
      try{
        const source=path.join(tempDir,`source${ext}`);await fs.writeFile(source,file.buffer);
        const mp4=path.join(folder,`${key}.mp4`);
        execFileSync('ffmpeg',['-y','-i',source,'-an','-c:v','libx264','-preset','veryfast','-crf','27','-movflags','+faststart','-vf','scale=w=1280:h=-2:force_original_aspect_ratio=decrease',mp4],{stdio:'ignore'});
        const posterPath=path.join(folder,`${key}-poster.jpg`);
        execFileSync('ffmpeg',['-y','-ss','1','-i',mp4,'-frames:v','1','-q:v','3',posterPath],{stdio:'ignore'});
        target=mp4;
        if(path.extname(posterPath)==='.jpg'&&sharp){
          const posterBuffer=await fs.readFile(posterPath);
          const saved=await saveImage(posterBuffer,`public/media/terrains/${key}-poster`,'image/jpeg',sharp);
          await fs.rm(posterPath,{force:true});
          item.poster=saved.src;
        }else item.poster=`/${path.relative(ROOT,posterPath).replaceAll(path.sep,'/')}`;
      }catch(error){console.warn(`  ffmpeg compression skipped: ${error.message}`);await fs.rm(path.join(folder,`${key}.mp4`),{force:true});await fs.rm(path.join(folder,`${key}-poster.jpg`),{force:true});target=path.join(folder,`${key}${ext}`);await fs.writeFile(target,file.buffer);}
      finally{await fs.rm(tempDir,{recursive:true,force:true});}
    }else await fs.writeFile(target,file.buffer);
    const poster=item.poster || await savePoster(item.posterUrl,key);
    const relative=path.relative(ROOT,target).replaceAll(path.sep,'/');
    existing.terrains[key] = { src:`/${relative}`, poster, source:item.provider, assetId:item.assetId, license:item.license, author:item.author, sourceUrl:item.sourceUrl, attributionText:item.attributionText, width:Number(item.width), height:Number(item.height), durationSec:item.durationSec??null, local:true };
    usedAssetIds.add(`${item.provider}:${item.assetId}`);
    if(item.provider!=='Coverr')usedSourceUrls.add(item.sourceUrl);
    existing.updatedAt = new Date().toISOString();
    await writeJson(TERRAIN_FILE, existing);
    console.log(`saved ${key}: ${item.provider} ${ext}`);
  } catch (error) { console.warn(`skipped ${key}: ${error.message}`); }
}

const coverage = Object.keys(existing.terrains).length;
const vehicleScenes = new Set(fleet.flatMap((vehicle) => vehicle.scenes));
console.log(`Terrain coverage: ${coverage}/22 day/night loops (${vehicleScenes.size} vehicle-scene types in catalogue); ffmpeg ${ffmpeg?'enabled':'not installed'}.`);
