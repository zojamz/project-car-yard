'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const vm = require('vm');

const ROOT_DIR = __dirname;
const DATA_DIR = path.join(ROOT_DIR, 'data');
const UPLOADS_DIR = path.join(ROOT_DIR, 'uploads');
const DB_PATH = path.join(DATA_DIR, 'db.json');

function loadEnvFile() {
    const envPath = path.join(ROOT_DIR, '.env');
    if (!fs.existsSync(envPath)) return;
    const raw = fs.readFileSync(envPath, 'utf8');
    raw.split(/\r?\n/).forEach((line) => {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#')) return;
        const eq = trimmed.indexOf('=');
        if (eq <= 0) return;
        const key = trimmed.slice(0, eq).trim();
        const val = trimmed.slice(eq + 1).trim().replace(/^['"]|['"]$/g, '');
        if (!(key in process.env)) process.env[key] = val;
    });
}
loadEnvFile();

const PORT = Number(process.env.PORT || 3000);
// Public hosting platforms must be able to reach the process through the container interface.
const HOST = process.env.HOST || '0.0.0.0';
const ADMIN_EMAIL = String(process.env.ADMIN_EMAIL || '').trim().toLowerCase();
const ADMIN_PASSWORD = String(process.env.ADMIN_PASSWORD || '');
const AUTH_SECRET = process.env.AUTH_SECRET || crypto.randomBytes(32).toString('hex');
const NOTIFY_WEBHOOK_URL = process.env.NOTIFY_WEBHOOK_URL || '';

const MAX_JSON_BYTES = 1024 * 1024;
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
const MAX_MEDIA_BYTES = 50 * 1024 * 1024;
const VALID_STATUSES = new Set(['New', 'Reviewed', 'Approved', 'In Workshop', 'Dispatched', 'Completed', 'Cancelled']);
const VALID_TYPES = new Set(['car-purchase', 'car-listing', 'parts-order', 'quote', 'inquiry', 'vin-upload']);

const MIME_TYPES = {
    '.html': 'text/html; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.png': 'image/png',
    '.webp': 'image/webp',
    '.gif': 'image/gif',
    '.svg': 'image/svg+xml',
    '.pdf': 'application/pdf',
    '.ico': 'image/x-icon',
    '.mp4': 'video/mp4',
    '.webm': 'video/webm',
    '.mov': 'video/quicktime',
    '.avi': 'video/x-msvideo',
    '.mkv': 'video/x-matroska',
    '.m4v': 'video/mp4'
};

function loadDomainData() {
    const dataFile = path.join(ROOT_DIR, 'js', 'data.js');
    const code = fs.readFileSync(dataFile, 'utf8');
    const sandbox = { window: {} };
    vm.runInNewContext(code, sandbox, { filename: 'js/data.js' });
    return sandbox.window.NyumbaData || {};
}

const DOMAIN = loadDomainData();

function ensureDirs() {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

function defaultDb() {
    return {
        nextSeq: 1001,
        requests: [],
        shortlists: {},
        yardRevision: 1,
        yardState: {
            buildList: Array.isArray(DOMAIN.initialBuildList) ? DOMAIN.initialBuildList : [],
            pickQueue: Array.isArray(DOMAIN.initialPickQueue) ? DOMAIN.initialPickQueue : [],
            priorityJobs: Array.isArray(DOMAIN.initialPriorityJobs) ? DOMAIN.initialPriorityJobs : [],
            archivedInquiries: Array.isArray(DOMAIN.initialArchivedInquiries) ? DOMAIN.initialArchivedInquiries : []
        },
        notifications: []
    };
}

function readDb() {
    ensureDirs();
    if (!fs.existsSync(DB_PATH)) {
        const fresh = defaultDb();
        fs.writeFileSync(DB_PATH, JSON.stringify(fresh, null, 2), 'utf8');
        return fresh;
    }
    try {
        const parsed = JSON.parse(fs.readFileSync(DB_PATH, 'utf8'));
        const base = defaultDb();
        return {
            nextSeq: Number(parsed.nextSeq) || base.nextSeq,
            requests: Array.isArray(parsed.requests) ? parsed.requests : [],
            shortlists: parsed.shortlists && typeof parsed.shortlists === 'object' ? parsed.shortlists : {},
            yardRevision: Number(parsed.yardRevision) || 1,
            yardState: parsed.yardState && typeof parsed.yardState === 'object' ? parsed.yardState : base.yardState,
            notifications: Array.isArray(parsed.notifications) ? parsed.notifications : []
        };
    } catch (_) {
        return defaultDb();
    }
}

function writeDb(db) {
    ensureDirs();
    const tmp = `${DB_PATH}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(db, null, 2), 'utf8');
    fs.renameSync(tmp, DB_PATH);
}

function signToken(payload, ttlSeconds) {
    const body = {
        ...payload,
        exp: Math.floor(Date.now() / 1000) + ttlSeconds
    };
    const encoded = Buffer.from(JSON.stringify(body)).toString('base64url');
    const sig = crypto.createHmac('sha256', AUTH_SECRET).update(encoded).digest('base64url');
    return `${encoded}.${sig}`;
}

function verifyToken(token, expectedRole) {
    if (!token || typeof token !== 'string') return null;
    const parts = token.split('.');
    if (parts.length !== 2) return null;
    const [encoded, sig] = parts;
    const expectedSig = crypto.createHmac('sha256', AUTH_SECRET).update(encoded).digest('base64url');
    const a = Buffer.from(sig);
    const b = Buffer.from(expectedSig);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    try {
        const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
        if (!payload || payload.exp < Math.floor(Date.now() / 1000)) return null;
        if (expectedRole && payload.role !== expectedRole) return null;
        return payload;
    } catch (_) {
        return null;
    }
}

function getBearer(req) {
    const auth = req.headers.authorization || '';
    if (!auth.startsWith('Bearer ')) return '';
    return auth.slice(7).trim();
}

function safeCompare(a, b) {
    const bufA = Buffer.from(String(a));
    const bufB = Buffer.from(String(b));
    if (bufA.length !== bufB.length) return false;
    return crypto.timingSafeEqual(bufA, bufB);
}

function sendJson(res, status, data) {
    const body = JSON.stringify(data);
    res.writeHead(status, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store'
    });
    res.end(body);
}

function readRawBody(req, maxBytes) {
    return new Promise((resolve, reject) => {
        let total = 0;
        const chunks = [];
        req.on('data', (chunk) => {
            total += chunk.length;
            if (total > maxBytes) {
                reject(Object.assign(new Error('Payload too large.'), { statusCode: 413 }));
                req.destroy();
                return;
            }
            chunks.push(chunk);
        });
        req.on('end', () => resolve(Buffer.concat(chunks)));
        req.on('error', reject);
    });
}

async function readJsonBody(req) {
    const buf = await readRawBody(req, MAX_JSON_BYTES);
    if (!buf.length) return {};
    try {
        return JSON.parse(buf.toString('utf8'));
    } catch (_) {
        throw Object.assign(new Error('Invalid JSON payload.'), { statusCode: 400 });
    }
}

function decodeVinVehicle(vin) {
    const wmi = vin.slice(0, 3);
    const prefix2 = vin.slice(0, 2);
    const yearMap = {
        F: 2015, G: 2016, H: 2017, J: 2018, K: 2019, L: 2020,
        M: 2021, N: 2022, P: 2023, R: 2024, S: 2025, T: 2026
    };
    const year = yearMap[vin[9]] || 2020;

    let make = 'Toyota';
    if (wmi === 'JTH' || wmi === '2T2') make = 'Lexus';
    else if (prefix2 === 'JT' || prefix2 === '4T' || prefix2 === '5T') make = 'Toyota';
    else if (prefix2 === 'JF') make = 'Subaru';
    else if (prefix2 === 'JM') make = 'Mazda';
    else if (prefix2 === 'JN') make = 'Nissan';
    else if (prefix2 === 'JH' || wmi === '1HG' || wmi === '2HG') make = 'Honda';
    else if (prefix2 === 'WB' || wmi === '5UX') make = 'BMW';
    else if (wmi === 'WDD' || wmi === 'W1K' || wmi === 'WDB' || wmi === '4JG') make = 'Mercedes-Benz';
    else if (prefix2 === 'WA') make = 'Audi';
    else if (prefix2 === 'WV') make = 'Volkswagen';
    else if (wmi === 'SAL') make = 'Land Rover';

    const allParts = Array.isArray(DOMAIN.parts) ? DOMAIN.parts : [];
    const matchedParts = allParts
        .filter((p) => String(p.make || '').toLowerCase() === make.toLowerCase())
        .slice(0, 6)
        .map((p) => ({
            id: p.id,
            name: p.name,
            oem: p.oem,
            make: p.make
        }));

    return {
        vehicle: `${year} ${make} (WMI ${wmi})`,
        source: 'catalog',
        fitmentConfirmed: false,
        matchSummary: `${year} ${make} · ${matchedParts.length} candidate catalog entries queued for OEM check`,
        parts: matchedParts
    };
}

async function dispatchOutboundNotification(reqRecord) {
    const entry = {
        id: `NTF-${Date.now()}`,
        requestId: reqRecord.id,
        type: reqRecord.type,
        customerName: reqRecord.customerName,
        phone: reqRecord.phone,
        createdAt: new Date().toISOString(),
        channel: NOTIFY_WEBHOOK_URL ? 'webhook' : 'server-log',
        delivered: !NOTIFY_WEBHOOK_URL
    };

    if (NOTIFY_WEBHOOK_URL) {
        try {
            const resp = await fetch(NOTIFY_WEBHOOK_URL, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ event: 'nyumba.request.created', request: reqRecord })
            });
            entry.delivered = resp.ok;
            entry.status = resp.status;
        } catch (err) {
            entry.delivered = false;
            entry.error = err.message;
        }
    } else {
        console.log(`[NOTIFY] New ${reqRecord.type} ${reqRecord.id} from ${reqRecord.customerName} (${reqRecord.phone})`);
    }
    return entry;
}

function serveStatic(req, res, pathname) {
    let rel = pathname === '/' || pathname === '/parts' || pathname === '/additionals' || pathname === '/quote' ? '/index.html'
        : pathname === '/cars' || pathname.startsWith('/cars/') ? '/cars.html'
        : pathname;
    try {
        rel = decodeURIComponent(rel);
    } catch (_) {
        sendJson(res, 400, { error: 'Bad URL path.' });
        return;
    }

    const normalized = rel.replace(/\\/g, '/').replace(/^\/+/, '');
    const lower = normalized.toLowerCase();
    if (
        !normalized ||
        lower.startsWith('data/') ||
        lower.startsWith('uploads/') ||
        lower === 'server.js' ||
        lower === 'package.json' ||
        lower.split('/').some((seg) => seg.startsWith('.'))
    ) {
        sendJson(res, 404, { error: 'Not found.' });
        return;
    }

    const absPath = path.resolve(ROOT_DIR, normalized);
    if (!absPath.startsWith(ROOT_DIR + path.sep)) {
        sendJson(res, 403, { error: 'Forbidden.' });
        return;
    }

    fs.stat(absPath, (err, stat) => {
        if (err || !stat.isFile()) {
            sendJson(res, 404, { error: 'Not found.' });
            return;
        }
        const ext = path.extname(absPath).toLowerCase();
        const mime = MIME_TYPES[ext] || 'application/octet-stream';
        res.writeHead(200, {
            'Content-Type': mime,
            'X-Content-Type-Options': 'nosniff'
        });
        fs.createReadStream(absPath).pipe(res);
    });
}

function sanitizeUploadPath(rawPath) {
    const clean = String(rawPath || '').replace(/^\/+/, '');
    if (!/^[a-zA-Z0-9_-]+\/[a-zA-Z0-9_-]+\.(pdf|jpg|jpeg|png|webp)$/.test(clean)) {
        return '';
    }
    const resolved = path.resolve(UPLOADS_DIR, clean);
    if (!resolved.startsWith(UPLOADS_DIR + path.sep)) return '';
    return clean;
}

function isValidCarListingPhoto(rel) {
    const abs = path.resolve(UPLOADS_DIR, rel);
    if (!abs.startsWith(UPLOADS_DIR + path.sep)) return false;
    let fd;
    try {
        if (fs.statSync(abs).size > MAX_UPLOAD_BYTES) return false;
        fd = fs.openSync(abs, 'r');
        const header = Buffer.alloc(12);
        const bytesRead = fs.readSync(fd, header, 0, header.length, 0);
        if (bytesRead < 12) return false;
        const ext = path.extname(abs).toLowerCase();
        if (ext === '.jpg' || ext === '.jpeg') return header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff;
        if (ext === '.png') return header.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
        if (ext === '.webp') return header.toString('ascii', 0, 4) === 'RIFF' && header.toString('ascii', 8, 12) === 'WEBP';
        return false;
    } catch (_) {
        return false;
    } finally {
        if (fd !== undefined) fs.closeSync(fd);
    }
}

const MEDIA_DIR = path.join(UPLOADS_DIR, 'media');
const USER_MEDIA_PATH = path.join(DATA_DIR, 'user-media.json');

function ensureMediaDirs() {
    ensureDirs();
    fs.mkdirSync(MEDIA_DIR, { recursive: true });
}

function readUserMedia() {
    ensureMediaDirs();
    if (!fs.existsSync(USER_MEDIA_PATH)) {
        const fresh = { vehicles: {} };
        fs.writeFileSync(USER_MEDIA_PATH, JSON.stringify(fresh, null, 2), 'utf8');
        return fresh;
    }
    try {
        const parsed = JSON.parse(fs.readFileSync(USER_MEDIA_PATH, 'utf8'));
        if (!parsed || typeof parsed !== 'object') return { vehicles: {} };
        if (!parsed.vehicles || typeof parsed.vehicles !== 'object') parsed.vehicles = {};
        return parsed;
    } catch (_) {
        return { vehicles: {} };
    }
}

function writeUserMedia(reg) {
    ensureMediaDirs();
    const tmp = `${USER_MEDIA_PATH}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(reg, null, 2), 'utf8');
    fs.renameSync(tmp, USER_MEDIA_PATH);
}

function sanitizeMediaPath(rawPath) {
    const clean = String(rawPath || '').replace(/^\/+/, '');
    if (!/^(?:[a-zA-Z0-9_-]+\/)+[a-zA-Z0-9_-]+\.(jpg|jpeg|png|webp|gif|mp4|webm|mov|m4v|avi|mkv)$/.test(clean)) {
        return '';
    }
    const resolved = path.resolve(MEDIA_DIR, clean);
    if (!resolved.startsWith(MEDIA_DIR + path.sep)) return '';
    return clean;
}

function extFromMime(mime) {
    const m = String(mime || '').toLowerCase();
    if (m === 'image/jpeg') return 'jpg';
    if (m === 'image/png') return 'png';
    if (m === 'image/webp') return 'webp';
    if (m === 'image/gif') return 'gif';
    if (m === 'video/mp4') return 'mp4';
    if (m === 'video/webm') return 'webm';
    if (m === 'video/quicktime') return 'mov';
    return '';
}

function slugify(s) {
    return String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'vehicle';
}

const server = http.createServer(async (req, res) => {
    const reqUrl = new URL(req.url || '/', `http://${req.headers.host || `${HOST}:${PORT}`}`);
    const pathname = reqUrl.pathname;
    const method = req.method || 'GET';

    try {
        if (method === 'GET' && pathname === '/api/health') {
            return sendJson(res, 200, { ok: true, time: new Date().toISOString() });
        }

        if (method === 'GET' && pathname === '/api/config') {
            const proto = req.headers['x-forwarded-proto'] || 'http';
            const hostHeader = req.headers.host || `${HOST}:${PORT}`;
            return sendJson(res, 200, {
                supabaseUrl: `${proto}://${hostHeader}`,
                publishableKey: 'nyumba-local-storage',
                mode: 'node-local'
            });
        }

        if (method === 'POST' && pathname.startsWith('/storage/v1/object/logbook-uploads/')) {
            const rel = sanitizeUploadPath(pathname.slice('/storage/v1/object/logbook-uploads/'.length));
            if (!rel) return sendJson(res, 400, { error: 'Invalid upload path.' });
            const ctype = String(req.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
            if (!['application/pdf', 'image/jpeg', 'image/png', 'image/webp'].includes(ctype)) {
                return sendJson(res, 400, { error: 'Unsupported file type.' });
            }
            const data = await readRawBody(req, MAX_UPLOAD_BYTES);
            if (!data.length) return sendJson(res, 400, { error: 'Empty upload.' });
            const target = path.resolve(UPLOADS_DIR, rel);
            fs.mkdirSync(path.dirname(target), { recursive: true });
            fs.writeFileSync(target, data);
            return sendJson(res, 200, { Key: `logbook-uploads/${rel}`, path: rel });
        }

        if (method === 'POST' && pathname === '/api/guest-session') {
            const body = await readJsonBody(req);
            let guestId = '';
            if (body.refreshToken) {
                const decoded = verifyToken(body.refreshToken, 'guest-refresh');
                if (decoded && decoded.guestId) guestId = decoded.guestId;
            }
            if (!guestId) guestId = `gst_${crypto.randomUUID()}`;
            return sendJson(res, 200, {
                guestId,
                access_token: signToken({ role: 'guest', guestId }, 60 * 60 * 24),
                refresh_token: signToken({ role: 'guest-refresh', guestId }, 60 * 60 * 24 * 30)
            });
        }

        if (method === 'GET' && pathname === '/api/media/user') {
            return sendJson(res, 200, readUserMedia());
        }

        if (method === 'GET' && pathname === '/api/listings') {
            const db = readDb();
            const listings = db.requests.filter((request) => request.type === 'car-listing' && request.status === 'Approved')
                .map((request) => {
                    const details = request.customization || {};
                    const imagePaths = Array.isArray(details.imagePaths) ? details.imagePaths : [];
                    return {
                        id: request.id,
                        make: request.vehicle && request.vehicle.make || '',
                        model: request.vehicle && request.vehicle.model || '',
                        year: Number(request.vehicle && request.vehicle.year) || 0,
                        price: Number(request.total) || 0,
                        mileage: Number(details.mileage) || 0,
                        condition: details.condition || '',
                        bodyType: details.bodyType || '',
                        fuel: details.fuel || '',
                        transmission: details.transmission || '',
                        location: details.location || '',
                        seller: request.customerName || 'Private seller',
                        phone: String(request.phone || '').replace(/[^\d+]/g, ''),
                        sellerType: 'Private seller',
                        imageUrls: imagePaths.map((_, index) => `/api/car-listing-images/${encodeURIComponent(request.id)}/${index}`)
                    };
                });
            return sendJson(res, 200, { listings });
        }

        const listingImageMatch = method === 'GET' && pathname.match(/^\/api\/car-listing-images\/(REQ-\d+)\/(\d+)$/);
        if (listingImageMatch) {
            const db = readDb();
            const request = db.requests.find((entry) => entry.id === listingImageMatch[1] && entry.type === 'car-listing' && entry.status === 'Approved');
            const imagePaths = request && request.customization && Array.isArray(request.customization.imagePaths)
                ? request.customization.imagePaths : [];
            const rel = sanitizeUploadPath(imagePaths[Number(listingImageMatch[2])] || '');
            if (!rel || !rel.startsWith('car-listings/')) return sendJson(res, 404, { error: 'Listing image not found.' });
            const abs = path.resolve(UPLOADS_DIR, rel);
            if (!abs.startsWith(UPLOADS_DIR + path.sep) || !fs.existsSync(abs)) {
                return sendJson(res, 404, { error: 'Listing image not found.' });
            }
            const ext = path.extname(abs).toLowerCase();
            res.writeHead(200, {
                'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
                'Cache-Control': 'no-store',
                'X-Content-Type-Options': 'nosniff'
            });
            fs.createReadStream(abs).pipe(res);
            return;
        }

        if (pathname === '/api/shortlist') {
            const guest = verifyToken(getBearer(req), 'guest');
            if (!guest) return sendJson(res, 401, { error: 'Guest session required.' });
            const db = readDb();
            if (method === 'GET') {
                const items = Array.isArray(db.shortlists[guest.guestId]) ? db.shortlists[guest.guestId] : [];
                return sendJson(res, 200, { items });
            }
            if (method === 'PUT') {
                const body = await readJsonBody(req);
                const items = Array.isArray(body.items)
                    ? [...new Set(body.items.filter((x) => typeof x === 'string' && x.length <= 80))].slice(0, 100)
                    : [];
                db.shortlists[guest.guestId] = items;
                writeDb(db);
                return sendJson(res, 200, { items });
            }
        }

        if (method === 'POST' && pathname === '/api/fitment') {
            const body = await readJsonBody(req);
            const vin = String(body.vin || '').trim().toUpperCase();
            if (!/^[A-HJ-NPR-Z0-9]{17}$/.test(vin)) {
                return sendJson(res, 400, { error: 'Enter a valid 17-character VIN or chassis number.' });
            }
            return sendJson(res, 200, decodeVinVehicle(vin));
        }

        if (method === 'POST' && pathname === '/api/requests') {
            const body = await readJsonBody(req);
            const type = VALID_TYPES.has(body.type) ? body.type : 'inquiry';
            const customerName = String(body.customerName || '').trim().slice(0, 120);
            const phone = String(body.phone || '').trim().slice(0, 60);
            if (!customerName || !phone) {
                return sendJson(res, 400, { error: 'Customer name and phone number are required.' });
            }

            let vehicle = body.vehicle && typeof body.vehicle === 'object' ? body.vehicle : null;
            let customization = body.customization && typeof body.customization === 'object' ? body.customization : null;
            let attachmentPath = sanitizeUploadPath(body.attachmentPath || '');
            let total = Number(body.total) || 0;

            if (type === 'car-listing') {
                const email = String(body.email || '').trim().slice(0, 120);
                const make = String(vehicle && vehicle.make || '').trim().slice(0, 60);
                const model = String(vehicle && vehicle.model || '').trim().slice(0, 80);
                const year = Number(vehicle && vehicle.year);
                const sellerPrice = Number(customization && customization.sellerPrice);
                const mileage = Number(customization && customization.mileage);
                const location = String(customization && customization.location || '').trim().slice(0, 80);
                const condition = String(customization && customization.condition || '').trim().slice(0, 40);
                const bodyType = String(customization && customization.bodyType || '').trim().slice(0, 40);
                const fuel = String(customization && customization.fuel || '').trim().slice(0, 40);
                const transmission = String(customization && customization.transmission || '').trim().slice(0, 40);
                const imagePaths = Array.isArray(customization && customization.imagePaths) ? customization.imagePaths : [];
                const currentYear = new Date().getUTCFullYear();
                const phoneDigits = phone.replace(/\D/g, '');
                const validConditions = new Set(['Kenyan used', 'Foreign used', 'Brand new']);
                const validBodyTypes = new Set(['Saloon', 'Hatchback', 'SUV', 'Station wagon', 'Pickup', 'Van or bus', 'Other']);
                const validFuelTypes = new Set(['Petrol', 'Diesel', 'Hybrid', 'Electric']);
                const validTransmissions = new Set(['Automatic', 'Manual', 'CVT', 'Other']);

                if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
                    return sendJson(res, 400, { error: 'Enter a valid email address.' });
                }
                if (phoneDigits.length < 7 || phoneDigits.length > 15) {
                    return sendJson(res, 400, { error: 'Enter a valid phone number.' });
                }
                if (!make || !model || !Number.isInteger(year) || year < 1950 || year > currentYear + 1) {
                    return sendJson(res, 400, { error: 'Enter a valid make, model, and year.' });
                }
                if (!Number.isSafeInteger(sellerPrice) || sellerPrice < 1 || sellerPrice > 1000000000) {
                    return sendJson(res, 400, { error: 'Enter a valid asking price in KES.' });
                }
                if (!Number.isSafeInteger(mileage) || mileage < 0 || mileage > 10000000 || !location ||
                    !validConditions.has(condition) || !validBodyTypes.has(bodyType) ||
                    !validFuelTypes.has(fuel) || !validTransmissions.has(transmission)) {
                    return sendJson(res, 400, { error: 'Complete the vehicle details before submitting.' });
                }
                if (imagePaths.length < 1 || imagePaths.length > 8) {
                    return sendJson(res, 400, { error: 'Add between 1 and 8 car photos.' });
                }
                const safeImages = imagePaths.map((item) => sanitizeUploadPath(item));
                if (safeImages.some((item) => !item || !item.startsWith('car-listings/')) || new Set(safeImages).size !== safeImages.length) {
                    return sendJson(res, 400, { error: 'One or more car photos are invalid.' });
                }
                if (safeImages.some((item) => !isValidCarListingPhoto(item))) {
                    return sendJson(res, 400, { error: 'One or more photos are missing or are not valid images. Upload them again.' });
                }

                const commission = Math.round(sellerPrice * 0.05);
                const listingPrice = sellerPrice + commission;
                vehicle = { label: `${year} ${make} ${model}`, make, model, year };
                customization = {
                    sellerPrice,
                    commissionRate: 0.05,
                    commission,
                    listingPrice,
                    mileage,
                    condition,
                    bodyType,
                    fuel,
                    transmission,
                    location,
                    imagePaths: safeImages
                };
                attachmentPath = safeImages[0];
                total = listingPrice;
            }

            const db = readDb();
            const id = `REQ-${db.nextSeq++}`;
            const record = {
                id,
                type,
                status: 'New',
                createdAt: new Date().toISOString(),
                customerName,
                phone,
                email: String(body.email || '').trim().slice(0, 120),
                notes: String(body.notes || '').trim().slice(0, 1200),
                vin: String(body.vin || '').trim().toUpperCase().slice(0, 17),
                attachmentPath,
                fileName: attachmentPath ? path.basename(attachmentPath) : '',
                total,
                vehicle,
                customization,
                items: Array.isArray(body.items) ? body.items.slice(0, 50) : [],
                adminNotes: ''
            };

            db.requests.unshift(record);
            writeDb(db);
            const ntf = await dispatchOutboundNotification(record);
            const currentDb = readDb();
            currentDb.notifications.unshift(ntf);
            currentDb.notifications = currentDb.notifications.slice(0, 100);
            writeDb(currentDb);
            return sendJson(res, 201, { request: record });
        }

        if (method === 'POST' && pathname === '/api/admin/login') {
            const body = await readJsonBody(req);
            const email = String(body.email || '').trim().toLowerCase();
            const password = String(body.password || '');
            if (!ADMIN_EMAIL || !ADMIN_PASSWORD) {
                return sendJson(res, 503, { error: 'Admin authentication is not configured.' });
            }
            if (!safeCompare(email, ADMIN_EMAIL) || !safeCompare(password, ADMIN_PASSWORD)) {
                return sendJson(res, 401, { error: 'Invalid admin email or password.' });
            }
            const access_token = signToken({ role: 'admin', email }, 60 * 60 * 12);
            return sendJson(res, 200, { access_token, email });
        }

        if (method === 'GET' && pathname.startsWith('/api/attachments/')) {
            const rel = sanitizeUploadPath(decodeURIComponent(pathname.slice('/api/attachments/'.length)));
            const fileToken = reqUrl.searchParams.get('token') || '';
            const payload = verifyToken(fileToken, 'attachment');
            if (!rel || !payload || payload.path !== rel) {
                return sendJson(res, 401, { error: 'Invalid or expired attachment link.' });
            }
            const abs = path.resolve(UPLOADS_DIR, rel);
            if (!fs.existsSync(abs)) return sendJson(res, 404, { error: 'Attachment not found.' });
            const ext = path.extname(abs).toLowerCase();
            res.writeHead(200, {
                'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
                'X-Content-Type-Options': 'nosniff',
                'Content-Disposition': `inline; filename="${path.basename(abs)}"`
            });
            fs.createReadStream(abs).pipe(res);
            return;
        }

        if (pathname.startsWith('/api/admin/')) {
            const admin = verifyToken(getBearer(req), 'admin');
            if (!admin) return sendJson(res, 401, { error: 'Admin authentication required.' });

            const db = readDb();

            if (method === 'GET' && pathname === '/api/admin/attachment') {
                const rel = sanitizeUploadPath(reqUrl.searchParams.get('path') || '');
                if (!rel) return sendJson(res, 400, { error: 'Invalid attachment path.' });
                const fileToken = signToken({ role: 'attachment', path: rel }, 300);
                return sendJson(res, 200, { url: `/api/attachments/${encodeURIComponent(rel)}?token=${encodeURIComponent(fileToken)}` });
            }

            if (pathname === '/api/admin/yard-state') {
                if (method === 'GET') {
                    return sendJson(res, 200, { revision: db.yardRevision, state: db.yardState });
                }
                if (method === 'PUT') {
                    const body = await readJsonBody(req);
                    if (body.revision != null && Number(body.revision) !== db.yardRevision) {
                        return sendJson(res, 409, { error: 'Yard state was modified by another session. Reload to sync.' });
                    }
                    const nextState = body.state && typeof body.state === 'object' ? body.state : {};
                    db.yardState = {
                        buildList: Array.isArray(nextState.buildList) ? nextState.buildList : db.yardState.buildList,
                        pickQueue: Array.isArray(nextState.pickQueue) ? nextState.pickQueue : db.yardState.pickQueue,
                        priorityJobs: Array.isArray(nextState.priorityJobs) ? nextState.priorityJobs : db.yardState.priorityJobs,
                        archivedInquiries: Array.isArray(nextState.archivedInquiries) ? nextState.archivedInquiries : db.yardState.archivedInquiries
                    };
                    db.yardRevision += 1;
                    writeDb(db);
                    return sendJson(res, 200, { revision: db.yardRevision, state: db.yardState });
                }
            }

            if (pathname === '/api/admin/media') {
                if (method === 'GET') {
                    const slug = slugify(reqUrl.searchParams.get('slug') || '');
                    const reg = readUserMedia();
                    const entry = slug ? (reg.vehicles[slug] || { heroImage: null, angles: {}, videos: [] }) : null;
                    const all = slug ? (entry ? [entry] : []) : Object.keys(reg.vehicles).map((k) => ({ slug: k, ...reg.vehicles[k] }));
                    return sendJson(res, 200, { slug, entry, all: slug ? undefined : all });
                }
                if (method === 'DELETE') {
                    const rel = sanitizeMediaPath(reqUrl.searchParams.get('path') || '');
                    if (!rel) return sendJson(res, 400, { error: 'Invalid media path.' });
                    const abs = path.resolve(MEDIA_DIR, rel);
                    if (fs.existsSync(abs)) fs.unlinkSync(abs);
                    const reg = readUserMedia();
                    Object.keys(reg.vehicles).forEach((slug) => {
                        const v = reg.vehicles[slug];
                        if (v.heroImage && v.heroImage.indexOf(rel) !== -1) v.heroImage = null;
                        if (v.angles) Object.keys(v.angles).forEach((a) => { if (v.angles[a] && v.angles[a].src && v.angles[a].src.indexOf(rel) !== -1) delete v.angles[a]; });
                        if (Array.isArray(v.videos)) v.videos = v.videos.filter((x) => !String(x).includes(rel));
                    });
                    writeUserMedia(reg);
                    return sendJson(res, 200, { deleted: rel });
                }
            }

            if (method === 'POST' && pathname === '/api/admin/media/upload') {
                const slug = slugify(reqUrl.searchParams.get('slug') || '');
                if (!slug) return sendJson(res, 400, { error: 'slug is required.' });
                const kind = String(reqUrl.searchParams.get('kind') || 'image').toLowerCase();
                const angle = String(reqUrl.searchParams.get('angle') || (kind === 'video' ? 'video' : 'hero')).toLowerCase().replace(/[^a-z0-9_-]/g, '');
                const ctype = String(req.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
                const isVideo = kind === 'video' || ctype.startsWith('video/');
                const ext = extFromMime(ctype);
                if (!ext) return sendJson(res, 400, { error: 'Unsupported file type.' });
                const data = await readRawBody(req, MAX_MEDIA_BYTES);
                if (!data.length) return sendJson(res, 400, { error: 'Empty upload.' });
                ensureMediaDirs();
                const slugDir = path.join(MEDIA_DIR, slug);
                fs.mkdirSync(slugDir, { recursive: true });
                const stamp = Date.now();
                const rel = `${slug}/${angle}-${stamp}.${ext}`;
                const target = path.resolve(MEDIA_DIR, rel);
                if (!target.startsWith(MEDIA_DIR + path.sep)) return sendJson(res, 400, { error: 'Invalid path.' });
                fs.writeFileSync(target, data);
                const url = `/media/${rel}`;
                const reg = readUserMedia();
                if (!reg.vehicles[slug]) reg.vehicles[slug] = { heroImage: null, angles: {}, videos: [] };
                const v = reg.vehicles[slug];
                if (isVideo) {
                    if (!Array.isArray(v.videos)) v.videos = [];
                    v.videos.push(url);
                } else {
                    if (!v.angles || typeof v.angles !== 'object') v.angles = {};
                    v.angles[angle] = { src: url };
                    if (angle === 'hero' || !v.heroImage) v.heroImage = url;
                }
                writeUserMedia(reg);
                return sendJson(res, 201, { path: rel, url, slug, kind: isVideo ? 'video' : 'image', angle });
            }

            if (pathname === '/api/admin/requests') {
                if (method === 'GET') {
                    return sendJson(res, 200, { requests: db.requests });
                }
                if (method === 'DELETE') {
                    db.requests = [];
                    writeDb(db);
                    return sendJson(res, 200, { cleared: true });
                }
            }

            if (pathname.startsWith('/api/admin/requests/')) {
                const id = decodeURIComponent(pathname.slice('/api/admin/requests/'.length));
                const idx = db.requests.findIndex((r) => r.id === id);
                if (idx < 0) return sendJson(res, 404, { error: 'Request not found.' });

                if (method === 'PATCH') {
                    const body = await readJsonBody(req);
                    if (body.status !== undefined) {
                        if (!VALID_STATUSES.has(body.status)) return sendJson(res, 400, { error: 'Invalid status.' });
                        db.requests[idx].status = body.status;
                    }
                    if (body.adminNotes !== undefined) {
                        db.requests[idx].adminNotes = String(body.adminNotes).slice(0, 1200);
                    }
                    writeDb(db);
                    return sendJson(res, 200, { request: db.requests[idx] });
                }
                if (method === 'DELETE') {
                    db.requests.splice(idx, 1);
                    writeDb(db);
                    return sendJson(res, 200, { deleted: id });
                }
            }

            return sendJson(res, 404, { error: 'Unknown admin endpoint.' });
        }

        if (method === 'GET' && pathname.startsWith('/media/')) {
            const rel = sanitizeMediaPath(decodeURIComponent(pathname.slice('/media/'.length)));
            if (!rel) return sendJson(res, 400, { error: 'Invalid media path.' });
            const projectMediaDir = path.join(ROOT_DIR, 'media');
            const projectMediaPath = path.resolve(projectMediaDir, rel);
            const hasProjectMediaPath = rel.startsWith('cars/') &&
                projectMediaPath.startsWith(projectMediaDir + path.sep) &&
                fs.existsSync(projectMediaPath);
            const mediaRoot = hasProjectMediaPath ? projectMediaDir : MEDIA_DIR;
            const abs = path.resolve(mediaRoot, rel);
            if (!abs.startsWith(mediaRoot + path.sep)) return sendJson(res, 403, { error: 'Forbidden.' });
            fs.stat(abs, (err, stat) => {
                if (err || !stat.isFile()) return sendJson(res, 404, { error: 'Not found.' });
                const ext = path.extname(abs).toLowerCase();
                const mime = MIME_TYPES[ext] || 'application/octet-stream';
                res.writeHead(200, { 'Content-Type': mime, 'Cache-Control': 'public, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff' });
                fs.createReadStream(abs).pipe(res);
            });
            return;
        }

        if (method === 'GET' || method === 'HEAD') {
            return serveStatic(req, res, pathname);
        }

        sendJson(res, 404, { error: 'Endpoint not found.' });
    } catch (err) {
        const status = err.statusCode || 500;
        sendJson(res, status, { error: err.message || 'Internal server error.' });
    }
});

if (require.main === module) {
    server.listen(PORT, HOST, () => {
        console.log(`Nyumba Motors running at http://${HOST}:${PORT}`);
    });
}

module.exports = { server, readDb, writeDb };
