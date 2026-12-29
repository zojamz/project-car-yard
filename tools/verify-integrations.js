'use strict';
/* Boot the real server in-process on an ephemeral port and exercise the
 * public + admin APIs end-to-end, cleaning up the probe request after. */
process.env.ADMIN_EMAIL = process.env.ADMIN_EMAIL || 'admin@verify.local';
process.env.ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'verify-password-123';
process.env.AUTH_SECRET = process.env.AUTH_SECRET || 'verify-secret-not-for-production';

const path = require('path');
const fs = require('fs');
const ROOT = path.join(__dirname, '..');
const { server } = require(path.join(ROOT, 'server.js'));

const failures = [];
function check(cond, msg) { if (!cond) failures.push(msg); }

async function req(base, method, url, body, token) {
    const resp = await fetch(base + url, {
        method,
        headers: Object.assign({ 'Content-Type': 'application/json' }, token ? { Authorization: `Bearer ${token}` } : {}),
        body: body ? JSON.stringify(body) : undefined
    });
    const data = await resp.json().catch(() => ({}));
    return { status: resp.status, data };
}

(async () => {
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const base = `http://127.0.0.1:${server.address().port}`;
    let probeId = null;
    let listingId = null;
    let listingImagePath = '';
    let adminToken = '';
    try {
        let r = await req(base, 'GET', '/api/health');
        check(r.status === 200 && r.data.ok === true, 'GET /api/health');
        r = await req(base, 'GET', '/api/config');
        check(r.status === 200 && !!r.data.supabaseUrl, 'GET /api/config');

        r = await req(base, 'POST', '/api/fitment', { vin: 'JTMHV05J7B5123456' });
        check(r.status === 200 && /Toyota/.test(r.data.vehicle || ''), 'POST /api/fitment valid VIN');
        r = await req(base, 'POST', '/api/fitment', { vin: 'BAD' });
        check(r.status === 400, 'POST /api/fitment invalid VIN rejected');

        r = await req(base, 'POST', '/api/requests', { type: 'parts-order', customerName: '', phone: '' });
        check(r.status === 400, 'POST /api/requests validation');
        r = await req(base, 'POST', '/api/requests', {
            type: 'inquiry', customerName: 'Verify Probe', phone: '+254700000000',
            notes: 'integration probe (auto-deleted)', total: 100
        });
        check(r.status === 201 && r.data.request && /^REQ-/.test(r.data.request.id), 'POST /api/requests creates record');
        probeId = r.data.request && r.data.request.id;

        const uploadName = `verify-listing-${Date.now()}.png`;
        listingImagePath = `car-listings/${uploadName}`;
        const imageBytes = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/5XcAAAAASUVORK5CYII=', 'base64');
        const upload = await fetch(`${base}/storage/v1/object/logbook-uploads/${listingImagePath}`, {
            method: 'POST', headers: { 'Content-Type': 'image/png' }, body: imageBytes
        });
        check(upload.status === 200, 'POST listing photo upload');

        r = await req(base, 'POST', '/api/requests', {
            type: 'car-listing', customerName: 'Listing Probe', phone: '+254700000001', email: 'listing@example.test',
            total: 1,
            vehicle: { make: 'Toyota', model: 'Corolla', year: 2022 },
            customization: {
                sellerPrice: 1000000, mileage: 60000, condition: 'Kenyan used', bodyType: 'Saloon',
                fuel: 'Petrol', transmission: 'Automatic', location: 'Nairobi', imagePaths: [listingImagePath]
            }
        });
        check(r.status === 201 && r.data.request && r.data.request.total === 1050000, 'car listing adds a server-calculated 5% commission');
        check(r.status === 201 && r.data.request.customization.commission === 50000 && r.data.request.customization.listingPrice === 1050000, 'car listing stores the price breakdown');
        listingId = r.data.request && r.data.request.id;
        r = await req(base, 'GET', '/api/listings');
        check(r.status === 200 && !(r.data.listings || []).some((item) => item.id === listingId), 'unapproved car listing stays private');
        const privateImage = await fetch(`${base}/api/car-listing-images/${listingId}/0`);
        check(privateImage.status === 404, 'unapproved listing photos stay private');
        r = await req(base, 'POST', '/api/requests', {
            type: 'car-listing', customerName: 'Listing Probe', phone: '+254700000001', email: 'listing@example.test',
            vehicle: { make: 'Toyota', model: 'Corolla', year: 2022 },
            customization: { sellerPrice: 1000000, mileage: 0, condition: 'Kenyan used', bodyType: 'Saloon', fuel: 'Petrol', transmission: 'Automatic', location: 'Nairobi', imagePaths: [] }
        });
        check(r.status === 400, 'car listing requires photos');

        r = await req(base, 'POST', '/api/guest-session', {});
        check(r.status === 200 && !!r.data.access_token, 'POST /api/guest-session');
        const guest = r.data.access_token;
        r = await req(base, 'PUT', '/api/shortlist', { items: ['probe-slug'] }, guest);
        check(r.status === 200 && (r.data.items || []).includes('probe-slug'), 'PUT /api/shortlist');
        r = await req(base, 'GET', '/api/shortlist', null, guest);
        check(r.status === 200 && (r.data.items || []).includes('probe-slug'), 'GET /api/shortlist');

        r = await req(base, 'GET', '/api/admin/requests');
        check(r.status === 401, 'private admin requests stay protected without a token');
        r = await req(base, 'POST', '/api/admin/login', { email: process.env.ADMIN_EMAIL, password: 'wrong-password' });
        check(r.status === 401, 'admin login rejects bad password');
        r = await req(base, 'POST', '/api/admin/login', { email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD });
        check(r.status === 200 && !!r.data.access_token, 'admin login succeeds');
        adminToken = r.data.access_token;

        r = await req(base, 'GET', '/api/admin/requests', null, adminToken);
        check(r.status === 200 && Array.isArray(r.data.requests), 'GET /api/admin/requests');
        if (listingId) {
            r = await req(base, 'PATCH', `/api/admin/requests/${listingId}`, { status: 'Approved' }, adminToken);
            check(r.status === 200 && r.data.request.status === 'Approved', 'admin can approve a car listing');
            r = await req(base, 'GET', '/api/listings');
            const listing = (r.data.listings || []).find((item) => item.id === listingId);
            check(r.status === 200 && !!listing && listing.price === 1050000 && listing.phone === '+254700000001', 'approved car listing is public with the commission-inclusive price');
            const publicImage = await fetch(`${base}/api/car-listing-images/${listingId}/0`);
            check(publicImage.status === 200 && publicImage.headers.get('content-type') === 'image/png', 'approved listing photos are publicly available');
            r = await req(base, 'PATCH', `/api/admin/requests/${listingId}`, { status: 'Cancelled' }, adminToken);
            check(r.status === 200, 'admin can remove a listing from public status');
            r = await req(base, 'GET', '/api/listings');
            check(r.status === 200 && !(r.data.listings || []).some((item) => item.id === listingId), 'cancelled car listing is no longer public');
        }
        if (probeId) {
            r = await req(base, 'PATCH', `/api/admin/requests/${probeId}`, { status: 'Reviewed', adminNotes: 'probe' }, adminToken);
            check(r.status === 200 && r.data.request.status === 'Reviewed', 'PATCH /api/admin/requests/:id');
        }
        r = await req(base, 'GET', '/api/admin/yard-state', null, adminToken);
        check(r.status === 200 && !!r.data.state, 'GET /api/admin/yard-state');

        for (const page of ['/', '/cars', '/admin.html', '/sell.html', '/spec-sheet.html', '/css/style.css', '/css/sell.css', '/js/app.js', '/js/sell.js', '/api/media/user', '/images/brake-assembly-new.svg']) {
            const resp = await fetch(base + page);
            check(resp.status === 200, `GET ${page} -> ${resp.status}`);
        }
        const fleetPhoto = await fetch(base + '/media/cars/bmw-m3-competition-g80/hero.jpg');
        check(fleetPhoto.status === 200 && fleetPhoto.headers.get('content-type') === 'image/jpeg', 'GET nested fleet photo');
        const notFound = await fetch(base + '/definitely-not-here.html');
        check(notFound.status === 404, 'unknown path returns 404');
    } catch (err) {
        failures.push(`integration run threw: ${err.message}`);
    } finally {
        if (probeId && adminToken) {
            await req(base, 'DELETE', `/api/admin/requests/${probeId}`, null, adminToken).catch(() => {});
        }
        if (listingId && adminToken) {
            await req(base, 'DELETE', `/api/admin/requests/${listingId}`, null, adminToken).catch(() => {});
        }
        if (listingImagePath) {
            const imageFile = path.join(ROOT, 'uploads', listingImagePath);
            if (fs.existsSync(imageFile)) fs.unlinkSync(imageFile);
        }
        await new Promise((resolve) => server.close(resolve));
    }

    if (failures.length) {
        console.error('VERIFY-INTEGRATIONS FAILED:');
        failures.forEach((f) => console.error(' - ' + f));
        process.exit(1);
    }
    console.log('VERIFY-INTEGRATIONS OK: health, fitment, requests, guest shortlist, admin auth/CRUD, static routes');
})().catch((err) => { console.error(err); process.exit(1); });
