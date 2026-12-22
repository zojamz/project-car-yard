/* ============================================================================
   Nyumba Motors — Shared Persistent Store (Storefront <-> Admin Page)
   Classic script (file:// safe). Backed by localStorage with live storage sync.
   Exposes window.NyumbaStore.
   ============================================================================ */
(function (global) {
    'use strict';

    const STORAGE_KEY = 'nyumba-motors-requests-v3';

    function readRaw() {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        if (!Array.isArray(parsed)) {
            throw new Error('Stored request data is invalid. Clear the request store and try again.');
        }
        return parsed;
    }

    function writeRaw(list) {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
    }

    function ensureSeeded() {
        const existing = readRaw();
        if (existing === null) {
            writeRaw([]);
            return [];
        }
        return existing;
    }

    function getRequests() {
        return ensureSeeded();
    }

    function addRequest(payload) {
        const list = ensureSeeded();
        const seq = `${Date.now().toString(36).toUpperCase()}-${Math.floor(Math.random() * 1000).toString().padStart(3, '0')}`;
        const record = {
            id: payload.id || `REQ-${seq}`,
            type: payload.type || 'inquiry',
            status: payload.status || 'New',
            createdAt: new Date().toISOString(),
            customerName: payload.customerName || 'Walk-in / Web Customer',
            phone: payload.phone || '—',
            email: payload.email || '—',
            notes: payload.notes || '',
            vin: payload.vin || '',
            fileName: payload.fileName || '',
            total: Math.round(Number(payload.total) || 0),
            vehicle: payload.vehicle || null,
            customization: payload.customization || null,
            items: Array.isArray(payload.items) ? payload.items : [],
            adminNotes: payload.adminNotes || ''
        };
        list.unshift(record);
        writeRaw(list);
        return record;
    }

    function updateRequest(id, patch) {
        const list = ensureSeeded();
        const idx = list.findIndex((r) => r.id === id);
        if (idx < 0) return null;
        list[idx] = Object.assign({}, list[idx], patch, { updatedAt: new Date().toISOString() });
        writeRaw(list);
        return list[idx];
    }

    function deleteRequest(id) {
        const list = ensureSeeded();
        const next = list.filter((r) => r.id !== id);
        writeRaw(next);
        return next;
    }

    function clearRequests() {
        writeRaw([]);
        return [];
    }

    function onChange(cb) {
        global.addEventListener('storage', (e) => {
            if (e.key === STORAGE_KEY) {
                cb(getRequests());
            }
        });
    }

    global.NyumbaStore = {
        STORAGE_KEY,
        getRequests,
        addRequest,
        updateRequest,
        deleteRequest,
        clearRequests,
        onChange
    };
})(window);
