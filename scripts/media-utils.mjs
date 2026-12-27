// Shared helpers for the media pipeline scripts.
// Rules from MEDIA_PIPELINE.md: no fabricated URLs, credentials only from
// the environment, missing optional credentials never trigger auth calls,
// and assets enter the manifest only with license + credit + source.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const DATA_DIR = path.join(ROOT, 'data');
export const MANIFEST_PATH = path.join(DATA_DIR, 'media-manifest.json');
export const CACHE_DIR = path.join(DATA_DIR, 'media-cache');

export function parseArgs(argv) {
  const args = { flags: new Set(), values: {} };
  for (const raw of argv) {
    if (!raw.startsWith('--')) continue;
    const body = raw.slice(2);
    const eq = body.indexOf('=');
    if (eq === -1) args.flags.add(body);
    else args.values[body.slice(0, eq)] = body.slice(eq + 1);
  }
  args.has = (f) => args.flags.has(f);
  args.get = (k, d) => (k in args.values ? args.values[k] : d);
  args.flagshipsOnly = args.has('flagships-only');
  args.dryRun = args.has('dry-run');
  args.limit = Math.max(1, parseInt(args.get('limit', '0'), 10) || 0) || Infinity;
  return args;
}

export function slugify(str) {
  return String(str).replace(/½/g, '-1-2').normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '').replace(/-{2,}/g, '-');
}

export function loadManifest() {
  if (!fs.existsSync(MANIFEST_PATH)) {
    return { vehicles: {}, terrain: {}, updatedAt: new Date().toISOString() };
  }
  const parsed = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
  return {
    vehicles: parsed.vehicles && typeof parsed.vehicles === 'object' ? parsed.vehicles : {},
    terrain: parsed.terrain && typeof parsed.terrain === 'object' ? parsed.terrain : {},
    updatedAt: parsed.updatedAt || new Date().toISOString()
  };
}

export function saveManifest(manifest) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  manifest.updatedAt = new Date().toISOString();
  fs.writeFileSync(MANIFEST_PATH, JSON.stringify(manifest, null, 2) + '\n');
}

const COMMERCIAL_LICENSES = [
  /cc0/i, /public.domain/i, /cc.by(\s|-|$)/i, /cc.by-sa/i, /cc.by-nc-sa/i,
  /pdm/i, /pixabay/i, /pexels/i, /coverr/i, /unsplash/i, /mit/i, /apache/i, /gpl/i, /gfdl/i
];

export function isCommercialLicense(license) {
  if (!license) return false;
  // CC BY-NC (non-commercial, no share-alike) is not commercial use.
  if (/by-nc(?![-\w]*sa)/i.test(license) && !/by-nc-sa/i.test(license)) return false;
  return COMMERCIAL_LICENSES.some((re) => re.test(license));
}

export function validateEntry(entry, label) {
  const problems = [];
  if (!entry) return [`${label}: empty entry`];
  if (!entry.license) problems.push(`${label}: missing license`);
  else if (!isCommercialLicense(entry.license)) problems.push(`${label}: license not cleared for commercial use (${entry.license})`);
  if (!entry.credit) problems.push(`${label}: missing credit`);
  if (!entry.source) problems.push(`${label}: missing source`);
  return problems;
}

export function ensureCacheDir() {
  fs.mkdirSync(CACHE_DIR, { recursive: true });
  return CACHE_DIR;
}

export function cacheFile(key, ext) {
  ensureCacheDir();
  return path.join(CACHE_DIR, `${slugify(key)}.${String(ext || 'bin').replace(/[^a-z0-9]/gi, '')}`);
}

export function readCache(key) {
  const file = cacheFile(key, 'json');
  if (!fs.existsSync(file)) return null;
  try {
    const { at, body } = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (Date.now() - at > 24 * 60 * 60 * 1000) return null;
    return body;
  } catch { return null; }
}

export function writeCache(key, body) {
  ensureCacheDir();
  fs.writeFileSync(cacheFile(key, 'json'), JSON.stringify({ at: Date.now(), body }));
}

// Fetch JSON honouring Retry-After. Long waits surface as an error the caller
// logs instead of retrying early; credentials are only sent when the caller
// explicitly configured them (missing keys never reach here).
export async function fetchJson(url, options = {}) {
  const maxWaitMs = options.maxWaitMs ?? 15000;
  const resp = await fetch(url, options);
  if (resp.status === 429 || resp.status === 503) {
    const retryAfter = parseInt(resp.headers.get('retry-after') || '', 10);
    const waitMs = Number.isFinite(retryAfter) ? retryAfter * 1000 : 2000;
    if (waitMs > maxWaitMs) {
      throw new Error(`Rate limited by provider (Retry-After ${Math.ceil(waitMs / 1000)}s); skipping instead of retrying early.`);
    }
    await new Promise((r) => setTimeout(r, waitMs));
    return fetchJson(url, options);
  }
  if (!resp.ok) throw new Error(`HTTP ${resp.status} for ${url}`);
  return resp.json();
}

export async function downloadTo(filePath, url) {
  const resp = await fetch(url);
  if (!resp.ok) throw new Error(`Download failed HTTP ${resp.status}: ${url}`);
  const buf = Buffer.from(await resp.arrayBuffer());
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, buf);
  return buf;
}

export const USER_AGENT = 'Project-Car-Yard/1.0';

export function hasCommonsContact() {
  const contact = String(process.env.MEDIA_CONTACT_EMAIL || '').trim();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact);
}

export function safeExt(mimeType, url = '') {
  const mime = String(mimeType || '').toLowerCase();
  if (mime.includes('mp4')) return '.mp4';
  if (mime.includes('webm')) return '.webm';
  if (mime.includes('jpeg') || mime.includes('jpg')) return '.jpg';
  if (mime.includes('png')) return '.png';
  if (mime.includes('webp')) return '.webp';

  try {
    const pathname = new URL(url).pathname;
    const match = pathname.match(/\.(mp4|webm|jpg|jpeg|png|webp)$/i);
    if (match) return match[1].toLowerCase() === 'jpeg' ? '.jpg' : `.${match[1].toLowerCase()}`;
  } catch {}
  return '.bin';
}

export async function request(url, options = {}, attempt = 0) {
  const isCommons = /^https?:\/\/[^/]*commons\.wikimedia\.org/i.test(url);
  let headers = new Headers(options.headers || {});
  let userAgent = USER_AGENT;

  if (isCommons) {
    if (!hasCommonsContact()) {
      throw new Error('MEDIA_CONTACT_EMAIL is required for Wikimedia Commons requests');
    }
    userAgent += `; mailto:${process.env.MEDIA_CONTACT_EMAIL.trim()}`;
  }

  headers.set('User-Agent', userAgent);
  const response = await fetch(url, { ...options, headers });

  if (response.status === 429 || response.status === 503) {
    const retryAfterSeconds = parseInt(response.headers.get('retry-after') || '', 10);
    if (Number.isFinite(retryAfterSeconds) && retryAfterSeconds > 60) {
      const error = new Error(`Rate limited by provider (Retry-After ${retryAfterSeconds}s); skipping instead of retrying early.`);
      error.status = response.status;
      error.retryAfterSeconds = retryAfterSeconds;
      throw error;
    }
  }

  if (!response.ok) {
    throw new Error(`HTTP ${response.status} for ${url}`);
  }
  return response;
}
