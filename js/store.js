/* Shared request API for the storefront and authenticated admin page. */
(function (global) {
    'use strict';
    let token = '';
    let requests = [];
    const listeners = new Set();
    let pollTimer = null;

    async function api(path, options = {}) {
        const response = await fetch(path, {
            ...options,
            headers: {
                'Content-Type': 'application/json',
                ...(token ? { Authorization: `Bearer ${token}` } : {}),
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
        getRequests() { return requests.slice(); },
        loadRequests,
        startPolling,
        addRequest,
        updateRequest,
        deleteRequest,
        clearRequests,
        onChange(callback) { listeners.add(callback); return () => listeners.delete(callback); }
    };
})(window);
