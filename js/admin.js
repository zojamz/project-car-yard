/* =========================================================================
   Project Car Yard — Admin request console
   Public overview, protected login (/api/admin/login), request list + filters + search, KPIs, CSV
   export, hold-to-clear, detail drawer with status/notes PATCH, delete,
   and private attachment links. Degrades with a clear notice offline.
   ========================================================================= */
(function () {
    'use strict';

    var M = window.NyumbaMotion;
    var toast = M ? M.createToastStack() : { push: function () {} };
    var STORE = window.NyumbaStore || null;

    function $(s, r) { return (r || document).querySelector(s); }
    function $all(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
    function esc(s) { return M ? M.escapeHtml(s) : String(s == null ? '' : s); }
    function ksh(n) { return M ? M.formatKsh(n) : 'Ksh ' + Number(n || 0).toLocaleString('en-KE'); }
    function debounce(fn, ms) { var t; return function () { var a = arguments, s = this; clearTimeout(t); t = setTimeout(function () { fn.apply(s, a); }, ms); }; }

    var STATUSES = ['New', 'Reviewed', 'Approved', 'In Workshop', 'Dispatched', 'Completed', 'Cancelled'];
    var state = { requests: [], type: 'all', status: 'all', search: '', loading: false };
    var currentId = null;

    function token() { return STORE ? STORE.adminToken() : (loadJSON('nyumba-admin') || {}).access_token || ''; }
    function loadJSON(key) { try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch (e) { return null; } }
    function authHeaders() { return { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + token() }; }
    function apiError(resp, fallback) {
        return resp.json().catch(function () { return {}; }).then(function (d) {
            throw new Error(d.error || fallback || ('Request failed (' + resp.status + ')'));
        });
    }

    /* --------------------------- Session / views ------------------------- */
    function showLogin(errorMsg) {
        var main = document.getElementById('adminMain');
        var overview = document.getElementById('publicOverview');
        if (main) main.hidden = true;
        if (overview) overview.hidden = false;
        document.body.classList.remove('admin-authenticated');
        var err = document.getElementById('adminLoginError');
        if (err) {
            if (errorMsg) {
                err.hidden = false;
                err.textContent = errorMsg;
                var access = document.getElementById('privateAdminAccess');
                if (access) access.open = true;
            }
            else err.hidden = true;
        }
    }
    function showConsole() {
        var main = document.getElementById('adminMain');
        var overview = document.getElementById('publicOverview');
        if (main) main.hidden = false;
        if (overview) overview.hidden = true;
        document.body.classList.add('admin-authenticated');
    }
    function logout(msg) {
        if (STORE) STORE.setAdminSession(null);
        state.requests = [];
        closeDrawer();
        showLogin(msg || '');
    }

    /* --------------------------- Data loading ---------------------------- */
    function loadRequests() {
        if (!token()) { showLogin(''); return Promise.resolve(); }
        state.loading = true;
        renderList();
        return fetch('/api/admin/requests', { headers: authHeaders() })
            .then(function (resp) {
                if (resp.status === 401) { logout('Session expired — sign in again.'); throw new Error('Unauthorized'); }
                if (!resp.ok) return apiError(resp, 'Could not load requests.');
                return resp.json();
            })
            .then(function (data) {
                state.requests = (data && data.requests) || [];
                state.loading = false;
                showConsole();
                renderAll();
            })
            .catch(function (err) {
                state.loading = false;
                if (token()) {
                    showConsole();
                    renderListError(err);
                }
            });
    }

    function loadPublicOverview() {
        var count = document.getElementById('publicListingCount');
        var grid = document.getElementById('publicListingsGrid');
        if (!count || !grid) return Promise.resolve();
        return fetch('/api/listings')
            .then(function (resp) {
                if (!resp.ok) return apiError(resp, 'Could not load approved listings.');
                return resp.json();
            })
            .then(function (data) {
                var listings = data && Array.isArray(data.listings) ? data.listings : [];
                count.textContent = String(listings.length);
                var shown = listings.slice(0, 6);
                if (!shown.length) {
                    grid.innerHTML = '<p class="admin-empty">No approved seller listings are available right now. Browse the public fleet catalogue instead.</p>';
                    return;
                }
                grid.innerHTML = shown.map(function (listing) {
                    var title = [listing.year, listing.make, listing.model].filter(Boolean).join(' ');
                    var image = Array.isArray(listing.imageUrls) ? listing.imageUrls[0] : '';
                    if (!/^\/api\/car-listing-images\/REQ-\d+\/\d+$/.test(image)) image = '';
                    var imageHtml = image
                        ? '<img src="' + esc(image) + '" alt="' + esc(title || 'Listed vehicle') + '" loading="lazy">'
                        : '<div class="public-listing-image-placeholder" aria-hidden="true"><i class="fas fa-car-side"></i></div>';
                    var location = listing.location ? '<span>' + esc(listing.location) + '</span>' : '';
                    var price = Number(listing.price);
                    return '<article class="public-listing-card">' +
                        '<div class="public-listing-image">' + imageHtml + '</div>' +
                        '<div class="public-listing-copy"><h3>' + esc(title || 'Vehicle listing') + '</h3>' +
                        '<p class="public-listing-meta">' + location + '<span>Approved listing</span></p>' +
                        '<strong>' + (Number.isFinite(price) && price > 0 ? esc(ksh(price)) : 'Contact for price') + '</strong></div>' +
                        '</article>';
                }).join('');
            })
            .catch(function (err) {
                count.textContent = '—';
                grid.innerHTML = '<p class="admin-empty" role="status">Approved listings could not be loaded: ' + esc(err.message) + '</p>';
            });
    }

    /* --------------------------- Rendering ------------------------------- */
    function filtered() {
        var q = state.search.trim().toLowerCase();
        return state.requests.filter(function (r) {
            if (state.type !== 'all' && r.type !== state.type) return false;
            if (state.status !== 'all' && r.status !== state.status) return false;
            if (q) {
                var hay = [r.id, r.customerName, r.phone, r.email, r.vin, r.type].join(' ').toLowerCase();
                if (hay.indexOf(q) === -1) return false;
            }
            return true;
        });
    }
    function statusClass(s) {
        if (s === 'New') return 'status-badge st-new';
        if (s === 'Completed' || s === 'Dispatched' || s === 'Approved') return 'status-badge st-done';
        return 'status-badge';
    }
    function renderKpis() {
        var reqs = state.requests;
        var set = function (id, val) { var el = document.getElementById(id); if (el) el.textContent = val; };
        set('kpiTotal', String(reqs.length));
        set('kpiValue', ksh(reqs.reduce(function (s, r) { return s + (Number(r.total) || 0); }, 0)));
        set('kpiCustomBuilds', String(reqs.filter(function (r) { return r.type === 'car-purchase'; }).length));
        set('kpiPending', String(reqs.filter(function (r) { return r.status === 'New'; }).length));
        set('kpiActive', String(reqs.filter(function (r) { return r.status === 'Approved' || r.status === 'Dispatched'; }).length));
    }
    function requestTitle(r) {
        if (r.type === 'car-listing' && r.vehicle && r.vehicle.label) return 'Car listing · ' + r.vehicle.label;
        if (r.vehicle && r.vehicle.label) return r.vehicle.label;
        if (r.type === 'vin-upload') return 'VIN fitment request';
        if (r.type === 'car-purchase') return 'Car purchase / custom build';
        if (r.type === 'car-listing') return 'Car listing';
        if (r.type === 'parts-order') return 'Parts order';
        if (r.type === 'quote') return 'Quote request';
        return 'Inquiry';
    }
    function renderList() {
        var host = document.getElementById('adminRequestsList');
        if (!host) return;
        if (state.loading) {
            host.innerHTML = '<div class="admin-empty">Loading requests from the shared backend…</div>';
            return;
        }
        var list = filtered();
        if (!list.length) {
            host.innerHTML = '<div class="admin-empty">' +
                (state.requests.length ? 'No requests match the current filters.' : 'No requests yet. Submissions from the showroom will appear here.') +
                '</div>';
            return;
        }
        host.innerHTML = list.map(function (r) {
            var itemCount = (r.items || []).length;
            return '<button type="button" class="admin-row" data-open-request="' + esc(r.id) + '">' +
                '<span><span class="ar-id">' + esc(r.id) + ' · ' + (r.createdAt ? String(r.createdAt).slice(0, 16).replace('T', ' ') : '') + '</span>' +
                '<span class="ar-name" style="display:block">' + esc(r.customerName || 'Customer') + '</span>' +
                '<span class="ar-meta" style="display:block">' + esc(requestTitle(r)) + ' · ' + esc(r.phone || '') + (itemCount ? ' · ' + itemCount + ' item(s)' : '') + (r.vin ? ' · VIN ' + esc(r.vin) : '') + '</span></span>' +
                '<span><span class="type-badge">' + esc(r.type) + '</span> <span class="' + statusClass(r.status) + '">' + esc(r.status || 'New') + '</span></span>' +
                '<span class="ar-total">' + (r.total ? ksh(r.total) : '—') + '</span>' +
                '</button>';
        }).join('');
        $all('[data-open-request]', host).forEach(function (btn) {
            btn.addEventListener('click', function () { openRequest(btn.getAttribute('data-open-request')); });
        });
    }
    function renderListError(err) {
        var host = document.getElementById('adminRequestsList');
        if (host) {
            host.innerHTML = '<div class="admin-error">Backend unreachable: ' + esc(err.message) +
                '<br>Start the Node server (node server.js) and sign in again. Requests already shown are unaffected.</div>';
        }
        renderKpis();
    }
    function renderAll() { renderKpis(); renderList(); }

    /* --------------------------- Detail drawer --------------------------- */
    var backdrop = document.getElementById('drawerBackdrop');
    var drawer = document.getElementById('adminDetailDrawer');
    function openDrawer() {
        if (backdrop) backdrop.classList.add('is-open');
        if (drawer) drawer.classList.add('is-open');
        document.body.style.overflow = 'hidden';
    }
    function closeDrawer() {
        if (backdrop) backdrop.classList.remove('is-open');
        if (drawer) drawer.classList.remove('is-open');
        document.body.style.overflow = '';
        currentId = null;
    }
    if (backdrop) backdrop.addEventListener('click', closeDrawer);
    var closeBtn = document.getElementById('closeAdminDrawerBtn');
    if (closeBtn) closeBtn.addEventListener('click', closeDrawer);
    document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape') closeDrawer(); });

    function field(label, value) {
        if (value == null || value === '') return '';
        return '<div class="admin-detail-field"><label>' + esc(label) + '</label><div class="adf-val">' + esc(value) + '</div></div>';
    }
    function openRequest(id) {
        var r = null;
        state.requests.forEach(function (x) { if (x.id === id) r = x; });
        if (!r) return;
        currentId = id;
        var title = document.getElementById('adminDetailTitle');
        if (title) title.textContent = 'Request ' + r.id;
        var body = document.getElementById('adminDetailBody');
        var foot = document.getElementById('adminDetailFoot');
        var itemsHtml = '';
        if ((r.items || []).length) {
            itemsHtml = '<h4 style="margin:16px 0 8px">Items</h4>' + r.items.map(function (i) {
                return '<div class="mini-row"><div><div class="mr-name">' + esc(i.name || i.id || 'Item') + '</div>' +
                    '<div class="mr-meta">' + esc(i.id || '') + (i.qty ? ' · qty ' + i.qty : '') + '</div></div>' +
                    '<span class="tabular-nums">' + (i.price ? ksh(i.price * (i.qty || 1)) : '') + '</span></div>';
            }).join('');
        }
        var customizationHtml = '';
        if (r.customization && typeof r.customization === 'object') {
            if (r.type === 'car-listing') {
                var listing = r.customization;
                customizationHtml = '<h4 style="margin:16px 0 8px">Listing details</h4>' +
                    field('Seller amount', ksh(listing.sellerPrice)) +
                    field('Yard commission (5%)', ksh(listing.commission)) +
                    field('Public asking price', ksh(listing.listingPrice)) +
                    field('Mileage', Number(listing.mileage).toLocaleString('en-KE') + ' km') +
                    field('Condition', listing.condition) + field('Body type', listing.bodyType) +
                    field('Fuel', listing.fuel) + field('Transmission', listing.transmission) + field('Location', listing.location);
                if (Array.isArray(listing.imagePaths) && listing.imagePaths.length) {
                    customizationHtml += '<div class="admin-detail-field"><label>Car photos</label><div class="admin-detail-actions">' +
                        listing.imagePaths.map(function (_, index) {
                            return '<button type="button" class="btn btn-ghost btn-sm" data-open-listing-image="' + index + '">Open photo ' + (index + 1) + '</button>';
                        }).join('') + '</div></div>';
                }
            } else {
                customizationHtml = '<h4 style="margin:16px 0 8px">Request details</h4>' +
                    Object.keys(r.customization).map(function (k) { return field(k, String(r.customization[k])); }).join('');
            }
        }
        var attachmentHtml = '';
        if (r.attachmentPath && r.type !== 'car-listing') {
            attachmentHtml = '<div class="admin-detail-field"><label>Attachment</label>' +
                '<div><button type="button" class="btn btn-ghost btn-sm" id="adminAttachmentBtn"><i class="fas fa-paperclip"></i> Open ' + esc(r.fileName || 'logbook file') + '</button></div></div>';
        }
        body.innerHTML =
            field('Type', r.type) + field('Status', r.status) +
            field('Customer', r.customerName) + field('Phone', r.phone) + field('Email', r.email) +
            field('Submitted', r.createdAt ? String(r.createdAt).replace('T', ' ').slice(0, 19) : '') +
            field('Vehicle / title', requestTitle(r)) + field('VIN', r.vin) +
            field('Total', r.total ? ksh(r.total) : '') + field('Notes', r.notes) +
            attachmentHtml + customizationHtml + itemsHtml +
            '<div class="admin-detail-field" style="margin-top:16px"><label for="adminNotesInput">Admin notes</label>' +
            '<textarea id="adminNotesInput" rows="3" placeholder="Internal notes (shared with the console only)">' + esc(r.adminNotes || '') + '</textarea></div>';
        var statusOptions = STATUSES.map(function (s) {
            return '<option value="' + s + '"' + (s === r.status ? ' selected' : '') + '>' + s + '</option>';
        }).join('');
        foot.innerHTML =
            '<div class="admin-detail-field"><label for="adminStatusSelect">Status</label>' +
            '<select id="adminStatusSelect">' + statusOptions + '</select></div>' +
            '<div class="admin-detail-actions">' +
            '<button type="button" class="btn btn-primary" id="adminSaveBtn">Save status &amp; notes</button>' +
            '<button type="button" class="btn btn-danger" id="adminDeleteBtn">Delete request</button>' +
            '<a class="btn btn-ghost" href="spec-sheet.html?title=' + encodeURIComponent(requestTitle(r)) + '&amp;reference=' + encodeURIComponent(r.id) + '" target="_blank" rel="noopener">Spec Sheet</a>' +
            '</div>';
        var saveBtn = document.getElementById('adminSaveBtn');
        if (saveBtn) saveBtn.addEventListener('click', function () { saveRequest(r.id); });
        var delBtn = document.getElementById('adminDeleteBtn');
        if (delBtn) delBtn.addEventListener('click', function () { deleteRequest(r.id); });
        var attBtn = document.getElementById('adminAttachmentBtn');
        if (attBtn) attBtn.addEventListener('click', function () { openAttachment(r.attachmentPath); });
        $all('[data-open-listing-image]', body).forEach(function (btn) {
            btn.addEventListener('click', function () {
                var imageIndex = Number(btn.getAttribute('data-open-listing-image'));
                var imagePath = r.customization && r.customization.imagePaths && r.customization.imagePaths[imageIndex];
                if (imagePath) openAttachment(imagePath);
            });
        });
        openDrawer();
    }
    function patchRequest(id, payload) {
        return fetch('/api/admin/requests/' + encodeURIComponent(id), {
            method: 'PATCH', headers: authHeaders(), body: JSON.stringify(payload)
        }).then(function (resp) {
            if (resp.status === 401) { logout('Session expired — sign in again.'); throw new Error('Unauthorized'); }
            if (!resp.ok) return apiError(resp, 'Update failed.');
            return resp.json();
        });
    }
    function saveRequest(id) {
        var statusEl = document.getElementById('adminStatusSelect');
        var notesEl = document.getElementById('adminNotesInput');
        patchRequest(id, {
            status: statusEl ? statusEl.value : undefined,
            adminNotes: notesEl ? notesEl.value : undefined
        }).then(function (data) {
            var updated = data.request;
            state.requests = state.requests.map(function (r) { return r.id === id ? updated : r; });
            toast.push({ title: 'Request updated', desc: id + ' · ' + (updated && updated.status || ''), type: 'success' });
            renderAll();
            closeDrawer();
        }).catch(function (err) {
            if (err.message !== 'Unauthorized') toast.push({ title: 'Update failed', desc: err.message, type: 'error' });
        });
    }
    function deleteRequest(id) {
        if (!window.confirm('Delete request ' + id + '? This cannot be undone.')) return;
        fetch('/api/admin/requests/' + encodeURIComponent(id), { method: 'DELETE', headers: authHeaders() })
            .then(function (resp) {
                if (resp.status === 401) { logout('Session expired — sign in again.'); throw new Error('Unauthorized'); }
                if (!resp.ok) return apiError(resp, 'Delete failed.');
                return resp.json();
            })
            .then(function () {
                state.requests = state.requests.filter(function (r) { return r.id !== id; });
                toast.push({ title: 'Request deleted', desc: id, type: 'info' });
                renderAll();
                closeDrawer();
            })
            .catch(function (err) {
                if (err.message !== 'Unauthorized') toast.push({ title: 'Delete failed', desc: err.message, type: 'error' });
            });
    }
    function openAttachment(path) {
        fetch('/api/admin/attachment?path=' + encodeURIComponent(path), { headers: authHeaders() })
            .then(function (resp) {
                if (!resp.ok) return apiError(resp, 'Could not open attachment.');
                return resp.json();
            })
            .then(function (data) { if (data.url) window.open(data.url, '_blank', 'noopener'); })
            .catch(function (err) { toast.push({ title: 'Attachment unavailable', desc: err.message, type: 'error' }); });
    }

    /* --------------------------- CSV export ------------------------------ */
    function csvCell(v) {
        var s = String(v == null ? '' : v).replace(/"/g, '""');
        return '"' + s + '"';
    }
    function exportCsv() {
        var rows = filtered();
        var headers = ['id', 'type', 'status', 'createdAt', 'customerName', 'phone', 'email', 'vin', 'total', 'vehicle', 'notes'];
        var lines = [headers.join(',')];
        rows.forEach(function (r) {
            lines.push(headers.map(function (h) {
                if (h === 'vehicle') return csvCell(r.vehicle ? (r.vehicle.label || '') : '');
                return csvCell(r[h]);
            }).join(','));
        });
        var blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' });
        var url = URL.createObjectURL(blob);
        var a = document.createElement('a');
        a.href = url;
        a.download = 'project-car-yard-requests.csv';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
        toast.push({ title: 'CSV exported', desc: rows.length + ' request(s).', type: 'success' });
    }

    /* --------------------------- Wiring ---------------------------------- */
    function bindAdmin() {
        var form = document.getElementById('adminLoginForm');
        if (form) form.addEventListener('submit', function (ev) {
            ev.preventDefault();
            var emailEl = form.querySelector('[name="email"]');
            var passEl = form.querySelector('[name="password"]');
            var btn = document.getElementById('adminLoginBtn');
            var email = emailEl ? emailEl.value.trim() : '';
            var password = passEl ? passEl.value : '';
            if (btn) { btn.disabled = true; btn.textContent = 'Signing in…'; }
            fetch('/api/admin/login', {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email: email, password: password })
            }).then(function (resp) {
                return resp.json().catch(function () { return {}; }).then(function (data) {
                    if (!resp.ok) throw new Error(data.error || 'Sign-in failed (' + resp.status + ').');
                    return data;
                });
            }).then(function (data) {
                if (STORE) STORE.setAdminSession({ access_token: data.access_token, email: data.email || email });
                else { try { localStorage.setItem('nyumba-admin', JSON.stringify({ access_token: data.access_token, email: email })); } catch (e) {} }
                if (btn) { btn.disabled = false; btn.textContent = 'Sign in'; }
                toast.push({ title: 'Signed in', desc: data.email || email, type: 'success' });
                loadRequests();
            }).catch(function (err) {
                if (btn) { btn.disabled = false; btn.textContent = 'Sign in'; }
                showLogin(err.message);
            });
        });

        if (M) {
            var tabs = document.getElementById('adminFilterTabs');
            if (tabs) M.initPillTabs(tabs, function (v) { state.type = v; renderList(); });
        }
        var statusFilter = document.getElementById('adminStatusFilter');
        if (statusFilter) statusFilter.addEventListener('change', function () { state.status = statusFilter.value; renderList(); });

        var searchInput = document.getElementById('adminSearchInput');
        if (searchInput) searchInput.addEventListener('input', debounce(function () {
            state.search = searchInput.value;
            renderList();
        }, 150));

        var exportBtn = document.getElementById('exportCsvBtn');
        if (exportBtn) exportBtn.addEventListener('click', exportCsv);

        var clearBtn = document.getElementById('resetDemoHoldBtn');
        if (clearBtn && M) {
            M.initHoldButton(clearBtn, function () {
                fetch('/api/admin/requests', { method: 'DELETE', headers: authHeaders() })
                    .then(function (resp) {
                        if (resp.status === 401) { logout('Session expired — sign in again.'); throw new Error('Unauthorized'); }
                        if (!resp.ok) return apiError(resp, 'Clear failed.');
                        return resp.json();
                    })
                    .then(function () {
                        state.requests = [];
                        toast.push({ title: 'Requests cleared', type: 'info' });
                        renderAll();
                    })
                    .catch(function (err) {
                        if (err.message !== 'Unauthorized') toast.push({ title: 'Clear failed', desc: err.message, type: 'error' });
                    });
            }, 1200);
        }
        if (M) M.initThemeToggle(document.getElementById('themeToggleBtn'));
    }

    function init() {
        bindAdmin();
        loadPublicOverview();
        if (window.location.hash === '#privateAdminAccess') {
            var access = document.getElementById('privateAdminAccess');
            if (access) access.open = true;
        }
        if (token()) {
            showConsole();
            loadRequests();
            if (STORE && STORE.pullYardState) STORE.pullYardState();
        } else {
            showLogin('');
        }
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
    else init();

    window.NyumbaAdmin = { loadRequests: loadRequests, logout: logout, state: state };
})();
