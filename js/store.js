/* Shared request API for the storefront and authenticated admin page. */
(function (global) {
    'use strict';
    let token = '';
    let requests = [];
    const listeners = new Set();
    let pollTimer = null;
    let guestToken = '';
    let guestRefreshToken = '';
    let guestSessionPromise = null;
    let guestSessionFailure = null;
    let guestRetryAt = 0;

    async function api(path, options = {}, bearerToken = token) {
        const response = await fetch(path, {
            ...options,
            headers: {
                'Content-Type': 'application/json',
                ...(bearerToken ? { Authorization: `Bearer ${bearerToken}` } : {}),
                ...(options.headers || {})
            }
        });
        const body = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(body.error || 'Request could not be completed.');
        return body;
    }
    function emit() { listeners.forEach((fn) => fn(requests.slice())); }
    async function loadRequests() {
        const result = await api('/api/admin/requests');
        requests = Array.isArray(result.requests) ? result.requests : [];
        emit();
        return requests.slice();
    }
    function startPolling() {
        if (pollTimer) clearInterval(pollTimer);
        pollTimer = setInterval(() => loadRequests().catch(() => {}), 10000);
    }
    async function loadYardState() {
        return api('/api/admin/yard-state');
    }
    async function saveYardState(state, revision) {
        return api('/api/admin/yard-state', { method: 'PUT', body: JSON.stringify({ state, revision }) });
    }
    async function getAttachmentUrl(path) {
        const result = await api(`/api/admin/attachment?path=${encodeURIComponent(path)}`);
        return result.url;
    }
    async function ensureGuestSession() {
        if (guestToken) return guestToken;
        if (guestSessionFailure && Date.now() < guestRetryAt) throw guestSessionFailure;
        if (!guestSessionPromise) {
            guestSessionPromise = (async () => {
                try {
                    try { guestRefreshToken = localStorage.getItem('project-car-yard-guest-refresh') || ''; } catch (_) {}
                    const response = await api('/api/guest-session', {
                        method: 'POST',
                        body: JSON.stringify(guestRefreshToken ? { refreshToken: guestRefreshToken } : {})
                    }, '');
                    guestToken = response.access_token;
                    guestRefreshToken = response.refresh_token;
                    guestSessionFailure = null;
                    try { localStorage.setItem('project-car-yard-guest-refresh', guestRefreshToken); } catch (_) {}
                    return guestToken;
                } catch (error) {
                    guestSessionFailure = error;
                    guestRetryAt = Date.now() + 60000;
                    throw error;
                }
            })().finally(() => { guestSessionPromise = null; });
        }
        return guestSessionPromise;
    }
    async function loadShortlist() {
        const guest = await ensureGuestSession();
        const result = await api('/api/shortlist', {}, guest);
        return Array.isArray(result.items) ? result.items : [];
    }
    async function saveShortlist(items) {
        const guest = await ensureGuestSession();
        return api('/api/shortlist', { method: 'PUT', body: JSON.stringify({ items }) }, guest);
    }
    async function addRequest(payload) {
        const result = await api('/api/requests', { method: 'POST', body: JSON.stringify(payload) });
        return result.request;
    }
    async function updateRequest(id, patch) {
        const result = await api(`/api/admin/requests/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(patch) });
        requests = requests.map((r) => r.id === id ? result.request : r);
        emit();
        return result.request;
    }
    async function deleteRequest(id) {
        await api(`/api/admin/requests/${encodeURIComponent(id)}`, { method: 'DELETE' });
        requests = requests.filter((r) => r.id !== id);
        emit();
        return requests.slice();
    }
    async function clearRequests() {
        await api('/api/admin/requests', { method: 'DELETE' });
        requests = [];
        emit();
        return [];
    }
    global.NyumbaStore = {
        setToken(value) { token = value || ''; },
        hasToken() { return !!token; },
        getRequests() { return requests.slice(); },
        loadRequests,
        loadYardState,
        saveYardState,
        getAttachmentUrl,
        loadShortlist,
        saveShortlist,
        startPolling,
        addRequest,
        updateRequest,
        deleteRequest,
        clearRequests,
        onChange(callback) { listeners.add(callback); return () => listeners.delete(callback); }
    };
})(window);
