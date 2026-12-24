import fs from 'node:fs/promises';
import path from 'node:path';
import { ANGLES, MEDIA_FILE, ROOT, acceptedLicense, args, cachedJson, cleanText, download, flag, hasCommonsContact, licenseLabel, loadFleet, loadSharp, readJson, request, saveImage, writeJson } from './media-utils.mjs';

const angleTerms = {
  hero_34: 'front three quarter exterior', side_profile: 'side profile exterior', rear_34: 'rear three quarter exterior',
  front_detail: 'front grille headlight detail', wheel_brake: 'wheel brake rotor', interior_pov: 'interior dashboard cockpit',
  rear_cargo: 'trunk cargo boot pickup bed', powertrain_bay: 'engine bay motor'
};
const manifest = await readJson(MEDIA_FILE, { schemaVersion: 1, vehicles: {}, updatedAt: null });
manifest.vehicles ||= {};
const options = args();
const dryRun = flag(options, 'dry-run');
const refresh = flag(options, 'refresh');
const resume = flag(options, 'resume');
const limit = Math.max(1, Number(options.limit) || 25);
const requestedAngles=options.angles ? String(options.angles).split(',').filter(Boolean) : ANGLES;
const invalidAngles=requestedAngles.filter((angle)=>!ANGLES.includes(angle));
if(invalidAngles.length)throw new Error(`Unsupported angle(s): ${invalidAngles.join(', ')}. Choose: ${ANGLES.join(', ')}.`);
const angleFilter=requestedAngles;
const sharp = await loadSharp();
let openverseExhausted=false;
let openverseToken='';
let openverseTokenExpires=0;
const hasOpenverse=Boolean(process.env.OPENVERSE_CLIENT_ID?.trim()&&process.env.OPENVERSE_CLIENT_SECRET?.trim());
const hasPixabay=Boolean(process.env.PIXABAY_API_KEY?.trim());
const hasUnsplash=Boolean(process.env.UNSPLASH_ACCESS_KEY?.trim());
const hasCommons=hasCommonsContact();
const mediaProviders=[];
if(hasCommons) mediaProviders.push(commonsCandidates);
if(hasOpenverse) mediaProviders.push(openverseCandidates);
if(hasPixabay) mediaProviders.push(pixabayCandidates);
if(hasUnsplash) mediaProviders.push(unsplashCandidates);
if(!hasCommons) console.log('Wikimedia Commons skipped: MEDIA_CONTACT_EMAIL is not configured.');
if(!hasOpenverse) console.log('Openverse skipped: OAuth credentials are not configured.');
if(!hasPixabay) console.log('Pixabay skipped: API key is not configured.');
if(!hasUnsplash) console.log('Unsplash skipped: access key is not configured.');
const allFleet = await loadFleet();
let selected = allFleet.filter((vehicle) => (!options.region || vehicle.region === options.region) && (!options.slug || vehicle.slug === options.slug));
if (flag(options,'flagships-only')) selected = [...new Map(selected.map((vehicle) => [vehicle.region, selected.find((item) => item.region === vehicle.region)])).values()];
const fleet = selected.slice(0, limit);
if (!fleet.length) throw new Error('No vehicles match the requested region/slug.');
const refreshSlugs=new Set(fleet.map((vehicle)=>vehicle.slug));
const claimedSources=new Set(Object.entries(manifest.vehicles||{}).filter(([slug])=>!refresh||!refreshSlugs.has(slug)).flatMap(([,vehicle])=>Object.values(vehicle.angles||{}).map((item)=>item.sourceUrl).filter(Boolean)));
const skippedByReason=new Map();
const providerFailures=new Map();
const countSkip=(reason)=>skippedByReason.set(reason,(skippedByReason.get(reason)||0)+1);

function validModelTitle(vehicle, title) {
  const haystack = cleanText(title).toLowerCase().replace(/[^a-z0-9]+/g, ' ');
  const words = `${vehicle.make} ${vehicle.model}`.toLowerCase().replace(/[^a-z0-9]+/g, ' ').split(' ').filter((word) => word.length > 1);
  const modelWords = words.slice(1);
  return haystack.includes(words[0]) && modelWords.some((word) => haystack.includes(word));
}

async function commonsCandidates(vehicle, angle) {
  const query = `${vehicle.make} ${vehicle.model} ${vehicle.yearLabel || ''} ${angleTerms[angle]} filetype:bitmap`;
  const url = new URL('https://commons.wikimedia.org/w/api.php');
  for (const [key, value] of Object.entries({ action:'query', generator:'search', gsrsearch:query, gsrnamespace:'6', gsrlimit:'30', prop:'imageinfo', iiprop:'url|size|mime|extmetadata', iiurlwidth:'1800', format:'json', origin:'*' })) url.searchParams.set(key, value);
  const payload = await (await request(url)).json();
  if (payload.error) throw new Error(`Commons API ${payload.error.code || 'error'}: ${cleanText(payload.error.info || '')}`);
  return Object.values(payload.query?.pages || {}).map((page) => {
    const info = page.imageinfo?.[0] || {};
    const meta = info.extmetadata || {};
    const license = cleanText(meta.LicenseShortName?.value || meta.UsageTerms?.value || '');
    return {
      provider:'Wikimedia Commons', title:page.title, url:info.url, width:info.width, height:info.height, mime:info.mime,
      license, author:cleanText(meta.Artist?.value || meta.Credit?.value || 'Author not listed'),
      sourceUrl:`https://commons.wikimedia.org/wiki/${encodeURIComponent(page.title.replaceAll(' ', '_'))}`,
      attributionText:cleanText(`${meta.Artist?.value || meta.Credit?.value || 'Author not listed'} / ${license}`),
      fileName:page.title
    };
  });
}

async function openverseCandidates(vehicle, angle) {
  if (openverseExhausted) return [];
  const headers={};
  if (process.env.OPENVERSE_CLIENT_ID && process.env.OPENVERSE_CLIENT_SECRET) {
    if (!openverseToken || Date.now() >= openverseTokenExpires) {
      const form=new URLSearchParams({client_id:process.env.OPENVERSE_CLIENT_ID,client_secret:process.env.OPENVERSE_CLIENT_SECRET,grant_type:'client_credentials'});
      const tokenResponse=await request('https://api.openverse.org/v1/auth_tokens/token/',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:form},3100);
      const tokenPayload=await tokenResponse.json();
      if (!tokenPayload.access_token) throw new Error('Openverse token request did not return an access token.');
      openverseToken=tokenPayload.access_token;
      openverseTokenExpires=Date.now()+Math.max(60,Number(tokenPayload.expires_in)||3600)*1000-60000;
    }
    headers.Authorization=`Bearer ${openverseToken}`;
  }
  const url = new URL('https://api.openverse.org/v1/images/');
  url.searchParams.set('q', `${vehicle.make} ${vehicle.model} ${angleTerms[angle]}`);
  url.searchParams.set('license_type', 'commercial');
  url.searchParams.set('page_size', '20');
  let response;
  try { response=await request(url, {headers}, 3100); }
  catch (error) { if (error.status===429) openverseExhausted=true; throw error; }
  openverseExhausted=Number(response.headers.get('x-ratelimit-available-anon_search'))===0;
  const payload = await response.json();
  if (payload.detail || payload.error) throw new Error(`Openverse API: ${cleanText(payload.detail || payload.error)}`);
  return (payload.results || []).map((item) => ({
    provider:'Openverse', title:item.title, url:item.url, width:item.width, height:item.height, mime:item.filetype,
    license:item.license === 'pdm' ? 'Public Domain' : item.license === 'cc0' ? 'CC0' : `CC ${String(item.license || '').toUpperCase()}${item.license_version ? ` ${item.license_version}` : ''}`,
    author:item.creator || 'Creator not listed', sourceUrl:item.foreign_landing_url || item.detail_url,
    attributionText:item.attribution || `${item.creator || 'Creator not listed'} / ${item.license || 'License not listed'}`
  }));
}

async function pixabayCandidates(vehicle, angle) {
  if (!process.env.PIXABAY_API_KEY) return [];
  const url = new URL('https://pixabay.com/api/');
  url.searchParams.set('key', process.env.PIXABAY_API_KEY);
  url.searchParams.set('q', `${vehicle.make} ${vehicle.model} ${angleTerms[angle]}`);
  url.searchParams.set('image_type', 'photo');
  url.searchParams.set('safesearch', 'true');
  url.searchParams.set('per_page', '20');
  const payload = await cachedJson(url, {}, 'pixabay-images', 650);
  return (payload.hits || []).map((item) => ({ provider:'Pixabay', title:item.tags, url:item.largeImageURL, width:item.imageWidth, height:item.imageHeight, mime:'image/jpeg', license:'Pixabay Content License', author:item.user, sourceUrl:item.pageURL, attributionText:`${item.user} / Pixabay` }));
}

async function unsplashCandidates(vehicle, angle) {
  if (!process.env.UNSPLASH_ACCESS_KEY) return [];
  const url = new URL('https://api.unsplash.com/search/photos');
  url.searchParams.set('query', `${vehicle.make} ${vehicle.model} ${angleTerms[angle]}`);
  url.searchParams.set('per_page', '20');
  const payload = await (await request(url, { headers:{ Authorization:`Client-ID ${process.env.UNSPLASH_ACCESS_KEY}` } }, 3600)).json();
  return (payload.results || []).filter((photo)=>photo.links?.download_location).map((photo) => ({ provider:'Unsplash', title:photo.alt_description || vehicle.model, url:photo.urls?.regular, downloadLocation:photo.links.download_location, width:photo.width, height:photo.height, mime:'image/jpeg', license:'Unsplash License', author:photo.user?.name || 'Photographer', sourceUrl:`${photo.links.html}?utm_source=project_car_yard&utm_medium=referral`, attributionText:`Photo by ${photo.user?.name || 'Photographer'} on Unsplash` }));
}

async function findAsset(vehicle, angle) {
  const providers = mediaProviders;
  const seen = new Set();
  for (const provider of providers) {
    let candidates;
    try { candidates = await provider(vehicle, angle); }
    catch (error) {
      const failure=error.status===429?'rate limited':error.status>=500||/busy/i.test(error.message)?'search service busy':'request failed';
      providerFailures.set(provider.name,failure);
      if(provider===openverseCandidates&&error.status===429)openverseExhausted=true;
      continue;
    }
    if(!candidates.length)countSkip(`${provider.name}: no results`);
    for (const item of candidates) {
      if (!item.url) { countSkip('missing asset URL'); continue; }
      if (seen.has(item.url)) { countSkip('duplicate URL'); continue; }
      seen.add(item.url);
      if (item.sourceUrl && claimedSources.has(item.sourceUrl)) { countSkip('already used source'); continue; }
      if (!acceptedLicense(item.license) && !['Pixabay Content License','Unsplash License'].includes(item.license)) { countSkip('license not accepted'); continue; }
      const width=Number(item.width),height=Number(item.height);
      if (!Number.isFinite(width)||!Number.isFinite(height)||height<=0) { countSkip('invalid image dimensions'); continue; }
      if (width<900) { countSkip('resolution under 900px'); continue; }
      const ratio=width/height;
      if (ratio<1.25||ratio>2.1) { countSkip('portrait/crop aspect outside 1.25-2.1'); continue; }
      if (!validModelTitle(vehicle, item.title)) { countSkip('vehicle title mismatch'); continue; }
      if (String(item.mime).includes('svg') || /\b(?:diagram|schematic|illustration|blueprint|manual)\b/i.test(String(item.title||''))) { countSkip('SVG or diagram'); continue; }
      if (provider === unsplashCandidates) {
        await request(item.downloadLocation, { headers:{ Authorization:`Client-ID ${process.env.UNSPLASH_ACCESS_KEY}` } }, 3600);
        if (item.sourceUrl) claimedSources.add(item.sourceUrl);
        return { ...item, local:false };
      }
      try {
        const file = await download(item.url);
        if (!file.contentType.toLowerCase().startsWith('image/')) continue;
        const base = `public/media/cars/${vehicle.region}/${vehicle.slug}/angles/${angle}`;
        const paths = await saveImage(file.buffer, base, item.mime || file.contentType, sharp);
        if (item.sourceUrl) claimedSources.add(item.sourceUrl);
        return { ...item, ...paths, local:true };
      } catch (_) { countSkip('asset download failed'); }
    }
  }
  return null;
}

let matched = 0;
let skipped = 0;
for (const vehicle of fleet) {
  const current = manifest.vehicles[vehicle.slug] || { angles:{} };
  if (refresh) { current.angles = {}; delete current.heroImage; delete current.thumbImage; }
  current.angles ||= {};
  let vehicleMatched = false;
  console.log(`${dryRun ? '[dry-run] ' : ''}${vehicle.region}/${vehicle.slug}`);
  for (const angle of angleFilter) {
    if (resume && current.angles[angle]) { vehicleMatched = true; continue; }
    if (dryRun) { console.log(`  search ${angle}: ${vehicle.make} ${vehicle.model} ${angleTerms[angle]}`); continue; }
    const item = await findAsset(vehicle, angle);
    if (!item) { skipped++; console.log(`  no verified ${angle} asset`); continue; }
    current.angles[angle] = {
      src:item.src || item.url, source:item.provider, license:licenseLabel(item.license), author:item.author,
      sourceUrl:item.sourceUrl, attributionText:item.attributionText, width:Number(item.width), height:Number(item.height), local:item.local
    };
    if (angle === 'hero_34') { current.heroImage = current.angles[angle].src; current.thumbImage = item.thumbImage || current.angles[angle].src; }
    vehicleMatched = true;
    console.log(`  saved ${angle}: ${item.provider} (${current.angles[angle].license})`);
    await writeJson(MEDIA_FILE, manifest);
  }
  if (vehicleMatched) manifest.vehicles[vehicle.slug] = { ...current, updatedAt:new Date().toISOString() };
  if (manifest.vehicles[vehicle.slug]?.heroImage) matched++;
}
manifest.updatedAt = new Date().toISOString();
const all = allFleet;
const entries = Object.values(manifest.vehicles);
const heroMatched=entries.filter((item) => item.heroImage).length;
manifest.coverage = { heroMatched, withThreeAngles:entries.filter((item) => Object.keys(item.angles || {}).length >= 3).length, skipped:Math.max(0,all.length-heroMatched) };
if (!dryRun) await writeJson(MEDIA_FILE, manifest);
console.log(`Coverage: ${manifest.coverage.heroMatched}/${all.length} hero matched, ${manifest.coverage.withThreeAngles} with 3+ angles, ${manifest.coverage.skipped} vehicles still missing a hero; ${skipped} angle slots skipped in this batch.`);
console.log(`Candidate skip reasons: ${[...skippedByReason].map(([reason,count])=>`${reason}=${count}`).join('; ')||'none'}.`);
for(const [provider,reason] of providerFailures)console.log(`Provider fallback: ${provider} ${reason}; continuing with the next configured source.`);
