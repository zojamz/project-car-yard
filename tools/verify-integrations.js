'use strict';
/* Boot the real server in-process on an ephemeral port and exercise the
 * public + admin APIs end-to-end, cleaning up the probe request after. */
process.env.ADMIN_EMAIL = process.env.ADMIN_EMAIL || 'admin@verify.local';
process.env.ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'verify-password-123';
process.env.AUTH_SECRET = process.env.AUTH_SECRET || 'verify-secret-not-for-production';

const path = require('path');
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

        r = await req(base, 'POST', '/api/guest-session', {});
        check(r.status === 200 && !!r.data.access_token, 'POST /api/guest-session');
        const guest = r.data.access_token;
        r = await req(base, 'PUT', '/api/shortlist', { items: ['probe-slug'] }, guest);
        check(r.status === 200 && (r.data.items || []).includes('probe-slug'), 'PUT /api/shortlist');
        r = await req(base, 'GET', '/api/shortlist', null, guest);
        check(r.status === 200 && (r.data.items || []).includes('probe-slug'), 'GET /api/shortlist');

        r = await req(base, 'POST', '/api/admin/login', { email: process.env.ADMIN_EMAIL, password: 'wrong-password' });
        check(r.status === 401, 'admin login rejects bad password');
        r = await req(base, 'POST', '/api/admin/login', { email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD });
        check(r.status === 200 && !!r.data.access_token, 'admin login succeeds');
        adminToken = r.data.access_token;

        r = await req(base, 'GET', '/api/admin/requests', null, adminToken);
        check(r.status === 200 && Array.isArray(r.data.requests), 'GET /api/admin/requests');
        if (probeId) {
            r = await req(base, 'PATCH', `/api/admin/requests/${probeId}`, { status: 'Reviewed', adminNotes: 'probe' }, adminToken);
            check(r.status === 200 && r.data.request.status === 'Reviewed', 'PATCH /api/admin/requests/:id');
        }
        r = await req(base, 'GET', '/api/admin/yard-state', null, adminToken);
        check(r.status === 200 && !!r.data.state, 'GET /api/admin/yard-state');

        for (const page of ['/', '/cars', '/admin.html', '/spec-sheet.html', '/css/style.css', '/js/app.js', '/images/brake-assembly-new.svg']) {
            const resp = await fetch(base + page);
            check(resp.status === 200, `GET ${page} -> ${resp.status}`);
        }
        const notFound = await fetch(base + '/definitely-not-here.html');
        check(notFound.status === 404, 'unknown path returns 404');
    } catch (err) {
        failures.push(`integration run threw: ${err.message}`);
    } finally {
        if (probeId && adminToken) {
            await req(base, 'DELETE', `/api/admin/requests/${probeId}`, null, adminToken).catch(() => {});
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
