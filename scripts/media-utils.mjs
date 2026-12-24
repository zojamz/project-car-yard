import fs from 'node:fs/promises';
import path from 'node:path';
import vm from 'node:vm';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const MEDIA_FILE = path.join(ROOT, 'src/data/media-manifest.json');
export const TERRAIN_FILE = path.join(ROOT, 'src/data/terrain-manifest.json');
export const USER_AGENT = 'ProjectCarYardMediaIngest/1.0';
export const REGION_ORDER = ['germany','usa','japan','china','europe','south-korea','india','australia','africa','south-america','eurasia','middle-east-sea'];
export const ANGLES = ['hero_34','side_profile','rear_34','front_detail','wheel_brake','interior_pov','rear_cargo','powertrain_bay'];
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
let lastRequestAt = 0;

export function hasCommonsContact() {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(process.env.MEDIA_CONTACT_EMAIL || '').trim());
}

export function args() {
  const values = {};
  for (const item of process.argv.slice(2)) {
    if (item.startsWith('--')) {
      const [key, ...rest] = item.slice(2).split('=');
      values[key] = rest.length ? rest.join('=') : true;
    }
  }
  return values;
}

export function flag(options, key) { return options[key] === true || options[key] === 'true'; }

export async function loadFleet() {
  const all = [];
  for (const region of REGION_ORDER) {
    const file = path.join(ROOT, 'src/data/cars', `${region}.js`);
    const sandbox = { window: {} };
    vm.runInNewContext(await fs.readFile(file, 'utf8'), sandbox, { filename: file });
    all.push(...(sandbox.window.NyumbaFleetRegions?.[region] || []));
  }
  if (all.length !== 343) throw new Error(`Expected 343 vehicles, found ${all.length}.`);
  return all;
}

export async function readJson(file, fallback) {
  try { return JSON.parse(await fs.readFile(file, 'utf8')); }
  catch (error) { if (error.code === 'ENOENT') return fallback; throw error; }
}

export async function writeJson(file, value) {
  await fs.mkdir(path.dirname(file), { recursive: true });
  const temp = `${file}.${process.pid}.tmp`;
  await fs.writeFile(temp, `${JSON.stringify(value, null, 2)}\n`, 'utf8');
  await fs.rename(temp, file);
}

export async function request(url, options = {}, minIntervalMs = 850) {
  const requestUrl = new URL(url);
  const headers = new Headers(options.headers || {});
  const isWikimedia = requestUrl.hostname === 'wikimedia.org' || requestUrl.hostname.endsWith('.wikimedia.org');
  if (isWikimedia) {
    const contact = String(process.env.MEDIA_CONTACT_EMAIL || '').trim();
    if (!hasCommonsContact()) throw new Error('Set MEDIA_CONTACT_EMAIL before making Wikimedia requests.');
    headers.set('User-Agent', `${USER_AGENT} (mailto:${contact})`);
  } else if (!headers.has('User-Agent')) {
    headers.set('User-Agent', USER_AGENT);
  }
  const wait = Math.max(0, minIntervalMs - (Date.now() - lastRequestAt));
  if (wait) await pause(wait);
  let response;
  let retryAfterSeconds;
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      response = await fetch(requestUrl, { ...options, signal:options.signal || AbortSignal.timeout(15000), headers });
    } catch {
      if (attempt === 3) throw new Error(`Request timed out or failed for ${requestUrl.hostname}.`);
      await pause(1200 * (2 ** attempt));
      continue;
    }
    lastRequestAt = Date.now();
    if (response.status !== 429 && response.status < 500) break;
    const retryHeader=response.headers.get('retry-after') || '';
    retryAfterSeconds=Number(retryHeader);
    if(!Number.isFinite(retryAfterSeconds)&&retryHeader){
      const retryAt=Date.parse(retryHeader);
      retryAfterSeconds=Number.isFinite(retryAt)?Math.max(0,(retryAt-Date.now())/1000):NaN;
    }
    if (Number.isFinite(retryAfterSeconds) && retryAfterSeconds > 60) {
      const error=new Error(`HTTP ${response.status}; retry after ${Math.ceil(retryAfterSeconds)}s.`);
      error.status=response.status;
      error.retryAfterSeconds=retryAfterSeconds;
      throw error;
    }
    if (attempt === 3) break;
    const backoff = 1200 * (2 ** attempt);
    await pause(Number.isFinite(retryAfterSeconds) && retryAfterSeconds > 0 ? retryAfterSeconds * 1000 : backoff);
  }
  if (!response.ok) {
    const error=new Error(`HTTP ${response.status} for ${requestUrl.hostname}.`);
    error.status=response.status;
    if(Number.isFinite(retryAfterSeconds))error.retryAfterSeconds=retryAfterSeconds;
    throw error;
  }
  return response;
}

export function cleanText(value = '') {
  return String(value).replace(/<[^>]*>/g, ' ').replace(/&nbsp;/gi, ' ').replace(/&#0*39;/g, "'").replace(/&quot;/gi, '"').replace(/&amp;/gi, '&').replace(/\s+/g, ' ').trim();
}

export function acceptedLicense(label = '') {
  const value = cleanText(label).toLowerCase();
  if (value.includes('noncommercial') || value.includes('non-commercial') || /\bcc\s*by[- ]?nc\b/.test(value)) return false;
  if (value.includes('no derivatives') || /\bcc\s*by[- ]?nd\b/.test(value)) return false;
  return value.includes('public domain') || value.includes('cc0') || /\bcc\s*by(?:[- ]?sa)?(?:[- ]|$|\d)/.test(value) || ['by','by-sa','pdm'].includes(value);
}

export function licenseLabel(value = '') {
  const text = cleanText(value);
  const normalized = text.toLowerCase();
  if (normalized.includes('public domain') || normalized === 'pdm') return 'Public Domain';
  if (normalized.includes('cc0')) return 'CC0';
  if (normalized.includes('by-sa') || normalized.includes('by sa') || normalized === 'by-sa') return 'CC BY-SA';
  if (normalized.includes('cc by') || normalized === 'by') return 'CC BY';
  return text;
}

export function imageDimensions(width, height, minimumWidth = 900) {
  return Number(width) >= minimumWidth && Number(height) > 0 && Number(width) / Number(height) >= 1.25 && Number(width) / Number(height) <= 2.1;
}

export function safeExt(mime, url = '') {
  const clean = String(mime || '').toLowerCase();
  if (clean.includes('jpeg') || clean.includes('jpg')) return '.jpg';
  if (clean.includes('png')) return '.png';
  if (clean.includes('webp')) return '.webp';
  if (clean.includes('mp4')) return '.mp4';
  if (clean.includes('webm')) return '.webm';
  if (clean.includes('ogg')) return '.ogv';
  const ext = path.extname(new URL(url).pathname).toLowerCase();
  return ['.jpg','.jpeg','.png','.webp','.mp4','.webm','.ogv'].includes(ext) ? (ext === '.jpeg' ? '.jpg' : ext) : '';
}

export async function saveImage(bytes, basePath, mime, sharp) {
  await fs.mkdir(path.dirname(basePath), { recursive: true });
  if (sharp) {
    const full = `${basePath}.webp`;
    const thumb = `${basePath}-thumb.webp`;
    const image = sharp(bytes, { failOn: 'none' }).rotate();
    await image.clone().resize({ width: 1800, withoutEnlargement: true }).webp({ quality: 84, effort: 4 }).toFile(path.join(ROOT, full));
    await image.clone().resize({ width: 640, withoutEnlargement: true }).webp({ quality: 76, effort: 4 }).toFile(path.join(ROOT, thumb));
    return { src: `/${full.replaceAll(path.sep, '/')}`, thumbImage: `/${thumb.replaceAll(path.sep, '/')}` };
  }
  const ext = safeExt(mime);
  if (!ext) throw new Error(`Unsupported image format: ${mime}`);
  const file = `${basePath}${ext}`;
  await fs.writeFile(path.join(ROOT, file), bytes);
  return { src: `/${file.replaceAll(path.sep, '/')}`, thumbImage: `/${file.replaceAll(path.sep, '/')}` };
}

export async function download(url, maxBytes = 30 * 1024 * 1024) {
  const response = await request(url, {}, 850);
  const contentType = response.headers.get('content-type') || '';
  const length = Number(response.headers.get('content-length') || 0);
  const maxSizeMb=Math.floor(maxBytes / (1024 * 1024));
  if (length > maxBytes) throw new Error(`Asset exceeds the ${maxSizeMb} MB safety limit.`);
  const buffer = Buffer.from(await response.arrayBuffer());
  if (buffer.length > maxBytes) throw new Error(`Asset exceeds the ${maxSizeMb} MB safety limit.`);
  return { buffer, contentType };
}

export async function cachedJson(url, options = {}, namespace = 'provider', minIntervalMs = 850) {
  const parsed=new URL(url);
  parsed.searchParams.delete('key');
  parsed.searchParams.delete('api_key');
  parsed.searchParams.delete('access_token');
  const cacheKey=crypto.createHash('sha256').update(`${parsed.origin}${parsed.pathname}?${parsed.searchParams}`).digest('hex');
  const cacheFile=path.join(ROOT,'data','media-cache',namespace,`${cacheKey}.json`);
  try {
    const cached=JSON.parse(await fs.readFile(cacheFile,'utf8'));
    if(Date.now()-Number(cached.fetchedAt)<24*60*60*1000) return cached.payload;
  } catch (_) {}
  const payload=await (await request(url,options,minIntervalMs)).json();
  await writeJson(cacheFile,{fetchedAt:Date.now(),payload});
  return payload;
}

export async function loadSharp() {
  try { return (await import('sharp')).default; }
  catch { return null; }
}
