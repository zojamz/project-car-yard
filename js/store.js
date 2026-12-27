/* =========================================================================
   Project Car Yard — NyumbaStore
   Local-first state (cart, wishlist/shortlist, yard desk lists, orders,
   quotes) persisted to localStorage, synced to the Node backend when
   available: guest shortlist (/api/guest-session + /api/shortlist),
   request submission (/api/requests) and admin yard-state
   (/api/admin/yard-state). Degrades gracefully offline / on file://.
   ========================================================================= */
(function () {
    'use strict';

    var LS_KEY = 'nyumba-yard-v1';
    var GUEST_KEY = 'nyumba-guest';
    var ADMIN_KEY = 'nyumba-admin';
    var PENDING_KEY = 'nyumba-pending-requests';

    function defaults() {
        var d = (typeof window !== 'undefined' && window.NyumbaData) || {};
        return {
            cart: [],
            wishlist: [],
            buildList: clone(d.initialBuildList || []),
            pickQueue: clone(d.initialPickQueue || []),
            priorityJobs: clone(d.initialPriorityJobs || []),
            archivedInquiries: clone(d.initialArchivedInquiries || []),
            orders: [],
            quotes: []
        };
    }
    function clone(v) { return JSON.parse(JSON.stringify(v || [])); }

    var state = loadState();
    var listeners = [];
    var yardRevision = null;
    var guestSession = loadJSON(GUEST_KEY);

    function loadJSON(key) {
        try { var raw = localStorage.getItem(key); return raw ? JSON.parse(raw) : null; }
        catch (e) { return null; }
    }
    function saveJSON(key, val) {
        try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) { /* storage unavailable */ }
    }
    function loadState() {
        var base = defaults();
        var saved = loadJSON(LS_KEY);
        if (!saved || typeof saved !== 'object') return base;
        ['cart', 'wishlist', 'buildList', 'pickQueue', 'priorityJobs', 'archivedInquiries', 'orders', 'quotes'].forEach(function (k) {
            if (Array.isArray(saved[k])) base[k] = saved[k];
        });
        return base;
    }
    function persist() { saveJSON(LS_KEY, state); notify(); }
    function notify() {
        listeners.slice().forEach(function (fn) { try { fn(state); } catch (e) { /* listener */ } });
    }
    function subscribe(fn) {
        listeners.push(fn);
        return function unsubscribe() {
            listeners = listeners.filter(function (f) { return f !== fn; });
        };
    }

    /* ------------------------------ Cart --------------------------------- */
    function cartCount() { return state.cart.reduce(function (n, i) { return n + (i.qty || 1); }, 0); }
    function cartTotal() {
        return state.cart.reduce(function (s, i) { return s + (i.price || 0) * (i.qty || 1); }, 0);
    }
    function addToCart(item) {
        if (!item || !item.id) return;
        var found = null;
        state.cart.forEach(function (i) { if (i.id === item.id && i.kind === item.kind) found = i; });
        if (found) found.qty = (found.qty || 1) + 1;
        else state.cart.push({
            id: item.id, kind: item.kind || 'part', name: item.name || item.id,
            price: Number(item.price) || 0, qty: Number(item.qty) || 1,
            ref: item.ref || item.id, note: item.note || '', vehicle: item.vehicle || null
        });
        persist();
    }
    function setCartQty(id, kind, qty) {
        state.cart = state.cart.filter(function (i) {
            if (i.id === id && i.kind === kind) {
                i.qty = qty;
                return qty > 0;
            }
            return true;
        });
        persist();
    }
    function removeFromCart(id, kind) {
        state.cart = state.cart.filter(function (i) { return !(i.id === id && i.kind === kind); });
        persist();
    }
    function clearCart() { state.cart = []; persist(); }

    /* ---------------------------- Wishlist ------------------------------- */
    function isWishlist(id) { return state.wishlist.indexOf(id) !== -1; }
    function toggleWishlist(id) {
        if (!id) return false;
        var idx = state.wishlist.indexOf(id);
        var on;
        if (idx === -1) { state.wishlist.push(id); on = true; }
        else { state.wishlist.splice(idx, 1); on = false; }
        persist();
        syncShortlist();
        return on;
    }
    function guestToken() { return guestSession && guestSession.access_token; }
    function ensureGuestSession() {
        var body = { refreshToken: (guestSession && guestSession.refresh_token) || '' };
        return fetch('/api/guest-session', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body)
        }).then(function (resp) {
            if (!resp.ok) throw new Error('Guest session unavailable');
            return resp.json();
        }).then(function (data) {
            guestSession = data;
            saveJSON(GUEST_KEY, data);
            return data;
        });
    }
    function syncShortlist() {
        if (typeof fetch === 'undefined') return Promise.resolve();
        return ensureGuestSession().then(function (g) {
            return fetch('/api/shortlist', {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + g.access_token },
                body: JSON.stringify({ items: state.wishlist.slice(0, 100) })
            });
        }).catch(function () { /* offline: localStorage copy remains authoritative */ });
    }
    function pullShortlist() {
        if (typeof fetch === 'undefined') return Promise.resolve(state.wishlist);
        return ensureGuestSession().then(function (g) {
            return fetch('/api/shortlist', { headers: { 'Authorization': 'Bearer ' + g.access_token } })
                .then(function (r) { return r.ok ? r.json() : null; })
                .then(function (data) {
                    if (data && Array.isArray(data.items)) {
                        state.wishlist = data.items;
                        persist();
                    }
                    return state.wishlist;
                });
        }).catch(function () { return state.wishlist; });
    }

    /* ---------------------------- Yard desk ------------------------------ */
    function reorderList(key, orderedIds) {
        var byId = {};
        state[key].forEach(function (item) { byId[item.id] = item; });
        var next = [];
        (orderedIds || []).forEach(function (id) { if (byId[id]) { next.push(byId[id]); delete byId[id]; } });
        /* orderedIds is authoritative (drag lists pass every row; removals pass the survivors) */
        state[key] = next;
        persist();
        persistYardState();
    }
    function addToBuild(item) {
        if (!item) return;
        state.buildList.unshift({
            id: item.id || ('BLD-' + Date.now()),
            name: item.name || item.id,
            ref: item.ref || item.id,
            price: Number(item.price) || 0,
            qty: Number(item.qty) || 1,
            note: item.note || ''
        });
        persist(); persistYardState();
    }
    function removeFromBuild(id) {
        state.buildList = state.buildList.filter(function (i) { return i.id !== id; });
        persist(); persistYardState();
    }
    function buildTotal() {
        return state.buildList.reduce(function (s, i) { return s + (i.price || 0) * (i.qty || 1); }, 0);
    }

    function adminToken() {
        var a = loadJSON(ADMIN_KEY);
        return a && a.access_token ? a.access_token : '';
    }
    function setAdminSession(session) {
        if (session) saveJSON(ADMIN_KEY, session);
        else { try { localStorage.removeItem(ADMIN_KEY); } catch (e) {} }
    }
    function yardPayload() {
        return {
            buildList: state.buildList, pickQueue: state.pickQueue,
            priorityJobs: state.priorityJobs, archivedInquiries: state.archivedInquiries
        };
    }
    function persistYardState() {
        var token = adminToken();
        if (!token || typeof fetch === 'undefined') return Promise.resolve();
        return fetch('/api/admin/yard-state', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + token },
            body: JSON.stringify({ revision: yardRevision, state: yardPayload() })
        }).then(function (resp) {
            if (resp.status === 409) return pullYardState().then(function () {});
            if (!resp.ok) throw new Error('Yard sync failed');
            return resp.json().then(function (d) { if (d && d.revision != null) yardRevision = d.revision; });
        }).catch(function () { /* local copy stays authoritative offline */ });
    }
    function pullYardState() {
        var token = adminToken();
        if (!token || typeof fetch === 'undefined') return Promise.resolve(state);
        return fetch('/api/admin/yard-state', { headers: { 'Authorization': 'Bearer ' + token } })
            .then(function (r) { return r.ok ? r.json() : null; })
            .then(function (data) {
                if (data && data.state) {
                    yardRevision = data.revision;
                    ['buildList', 'pickQueue', 'priorityJobs', 'archivedInquiries'].forEach(function (k) {
                        if (Array.isArray(data.state[k])) state[k] = data.state[k];
                    });
                    persist();
                }
                return state;
            }).catch(function () { return state; });
    }

    /* --------------------------- Requests -------------------------------- */
    function submitRequest(payload) {
        payload = payload || {};
        var body = {
            type: payload.type || 'inquiry',
            customerName: payload.customerName || '',
            phone: payload.phone || '',
            email: payload.email || '',
            notes: payload.notes || '',
            vin: payload.vin || '',
            attachmentPath: payload.attachmentPath || '',
            total: Number(payload.total) || 0,
            vehicle: payload.vehicle || null,
            customization: payload.customization || null,
            items: Array.isArray(payload.items) ? payload.items : []
        };
        function recordLocal(record) {
            var entry = {
                id: record.id || ('LOCAL-' + Date.now()),
                type: body.type, status: 'New', createdAt: new Date().toISOString(),
                customerName: body.customerName, phone: body.phone, email: body.email,
                notes: body.notes, vin: body.vin, total: body.total,
                items: body.items, vehicle: body.vehicle, customization: body.customization,
                localOnly: true
            };
            if (body.type === 'quote') state.quotes.unshift(entry);
            else state.orders.unshift(entry);
            persist();
            return entry;
        }
        if (typeof fetch === 'undefined') return Promise.resolve({ request: recordLocal(null), offline: true });
        return fetch('/api/requests', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body)
        }).then(function (resp) {
            return resp.json().catch(function () { return {}; }).then(function (data) {
                if (!resp.ok) throw new Error(data.error || 'Request failed (' + resp.status + ')');
                var rec = data.request || recordLocal(null);
                if (!rec.localOnly) {
                    var copy = JSON.parse(JSON.stringify(rec));
                    if (body.type === 'quote') state.quotes.unshift(copy); else state.orders.unshift(copy);
                    persist();
                }
                return data;
            });
        }).catch(function (err) {
            /* Offline / static preview: queue locally so the desk still works */
            var pending = loadJSON(PENDING_KEY) || [];
            pending.unshift(Object.assign({}, body, { queuedAt: new Date().toISOString(), error: err.message }));
            saveJSON(PENDING_KEY, pending.slice(0, 50));
            return { request: recordLocal(null), offline: true, error: err.message };
        });
    }
    function pendingRequests() { return loadJSON(PENDING_KEY) || []; }

    /* Upload a logbook/VIN file to the server storage shim. */
    function uploadLogbook(file) {
        if (!file) return Promise.reject(new Error('No file selected.'));
        var okTypes = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];
        if (okTypes.indexOf(file.type) === -1) return Promise.reject(new Error('Unsupported file type. Use PDF, JPEG, PNG, or WebP.'));
        if (file.size > 10 * 1024 * 1024) return Promise.reject(new Error('File is larger than 10 MB.'));
        var base = file.name.replace(/\.[^.]+$/, '').toLowerCase().replace(/[^a-z0-9_-]+/g, '-').slice(0, 40) || 'file';
        var ext = (file.name.split('.').pop() || 'pdf').toLowerCase();
        if (ext === 'jpg') ext = 'jpeg';
        if (['pdf', 'jpeg', 'png', 'webp'].indexOf(ext) === -1) ext = 'pdf';
        var rel = 'vin/' + Date.now() + '-' + base + '.' + ext;
        return fetch('/storage/v1/object/logbook-uploads/' + rel, {
            method: 'POST',
            headers: { 'Content-Type': file.type },
            body: file
        }).then(function (resp) {
            return resp.json().catch(function () { return {}; }).then(function (data) {
                if (!resp.ok) throw new Error(data.error || 'Upload failed.');
                return { path: data.path || rel, Key: data.Key };
            });
        });
    }

    window.NyumbaStore = {
        getState: function () { return state; },
        subscribe: subscribe,
        /* cart */
        addToCart: addToCart, setCartQty: setCartQty, removeFromCart: removeFromCart,
        clearCart: clearCart, cartCount: cartCount, cartTotal: cartTotal,
        /* wishlist */
        isWishlist: isWishlist, toggleWishlist: toggleWishlist,
        pullShortlist: pullShortlist, syncShortlist: syncShortlist,
        /* yard desk */
        reorderList: reorderList, addToBuild: addToBuild, removeFromBuild: removeFromBuild,
        buildTotal: buildTotal, pullYardState: pullYardState, persistYardState: persistYardState,
        /* requests + uploads */
        submitRequest: submitRequest, pendingRequests: pendingRequests, uploadLogbook: uploadLogbook,
        /* admin session */
        adminToken: adminToken, setAdminSession: setAdminSession,
        addOrder: function (entry) { state.orders.unshift(entry); persist(); },
        addQuote: function (entry) { state.quotes.unshift(entry); persist(); },
        updateOrderStatus: function (id, status) {
            state.orders.forEach(function (o) { if (o.id === id) o.status = status; });
            persist();
        },
        archiveOrder: function (id) {
            var found = null;
            state.orders = state.orders.filter(function (o) { if (o.id === id) { found = o; return false; } return true; });
            if (found) {
                state.archivedInquiries.unshift({
                    id: found.id, name: (found.customerName || 'Request') + ' — ' + (found.type || 'order'),
                    ref: found.id, price: Number(found.total) || 0, qty: 1,
                    note: 'Archived ' + new Date().toISOString().slice(0, 10)
                });
            }
            persist(); persistYardState();
            return found;
        },
        removeOrder: function (id) {
            var found = null;
            state.orders = state.orders.filter(function (o) { if (o.id === id) { found = o; return false; } return true; });
            persist();
            return found;
        },
        restoreOrder: function (entry) { if (entry) { state.orders.unshift(entry); persist(); } },
        reset: function () { state = defaults(); persist(); }
    };
})();
