/* ============================================================================
   Nyumba Motors — Admin Requests & Purchase Console Logic
   Classic script (file:// safe). Syncs live with index.html via NyumbaStore.
   ============================================================================ */
(function () {
    'use strict';

    const M = window.NyumbaMotion;
    const S = window.NyumbaStore;

    const STATUSES = ['New', 'Reviewed', 'Approved', 'In Workshop', 'Dispatched', 'Completed', 'Cancelled'];
    const TYPE_LABELS = {
        'car-purchase': 'Car & Custom Build',
        'parts-order': 'OEM Parts Order',
        'quote': 'Quote Request',
        'inquiry': 'Vehicle / General Inquiry',
        'vin-upload': 'VIN / Logbook Upload'
    };

    const toast = M.createToastStack();
    let filterType = 'all';
    let filterStatus = 'all';
    let searchQuery = '';

    function formatPrice(val) {
        return 'Ksh ' + Math.round(Number(val) || 0).toLocaleString('en-KE');
    }

    function escapeHtml(str) {
        return String(str || '').replace(/[&<>"']/g, (ch) => ({
            '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
        }[ch]));
    }

    function formatDate(iso) {
        if (!iso) return '—';
        try {
            const d = new Date(iso);
            return d.toLocaleString('en-KE', { dateStyle: 'medium', timeStyle: 'short' });
        } catch (_) {
            return String(iso);
        }
    }

    function statusClass(status) {
        return 'status-' + String(status || 'new').toLowerCase().replace(/\s+/g, '-');
    }

    function renderKpis(all) {
        const totalValue = all.reduce((sum, r) => sum + (Number(r.total) || 0), 0);
        const customBuilds = all.filter((r) => !!r.customization).length;
        const pending = all.filter((r) => r.status === 'New' || r.status === 'Reviewed').length;
        const active = all.filter((r) => ['Approved', 'In Workshop', 'Dispatched', 'Completed'].includes(r.status)).length;

        M.renderOdometer(document.getElementById('kpiTotal'), String(all.length));
        M.renderOdometer(document.getElementById('kpiValue'), formatPrice(totalValue));
        M.renderOdometer(document.getElementById('kpiCustomBuilds'), String(customBuilds));
        M.renderOdometer(document.getElementById('kpiPending'), String(pending));
        M.renderOdometer(document.getElementById('kpiActive'), String(active));
    }

    function filteredRequests() {
        const all = S.getRequests();
        const q = searchQuery.trim().toLowerCase();
        return all.filter((r) => {
            if (filterType !== 'all' && r.type !== filterType) return false;
            if (filterStatus !== 'all' && r.status !== filterStatus) return false;
            if (q) {
                const hay = [
                    r.id, r.customerName, r.phone, r.email, r.notes, r.vin, r.fileName,
                    r.vehicle ? r.vehicle.name : '',
                    ...(r.items || []).map((i) => `${i.oem} ${i.name} ${i.make || ''}`)
                ].join(' ').toLowerCase();
                if (!hay.includes(q)) return false;
            }
            return true;
        });
    }

    function renderCustomSwatches(cust) {
        if (!cust) return '';
        const chips = [];
        if (cust.ambientLight) {
            chips.push(`<span class="admin-swatch-chip"><span class="admin-swatch-dot" style="background:${escapeHtml(cust.ambientLight.hex || '#6366f1')};"></span>Ambient: ${escapeHtml(cust.ambientLight.name)}</span>`);
        }
        if (cust.seatMaterial) {
            chips.push(`<span class="admin-swatch-chip">Seats: ${escapeHtml(cust.seatMaterial.name)}</span>`);
        }
        if (cust.seatStyle) {
            chips.push(`<span class="admin-swatch-chip">Seat style: ${escapeHtml(cust.seatStyle.name)}</span>`);
        }
        if (cust.seatColor) {
            chips.push(`<span class="admin-swatch-chip"><span class="admin-swatch-dot" style="background:${escapeHtml(cust.seatColor.hex || '#1e293b')};"></span>${escapeHtml(cust.seatColor.name)}</span>`);
        }
        if (cust.screen) {
            chips.push(`<span class="admin-swatch-chip">Screen: ${escapeHtml(cust.screen.name)}</span>`);
        }
        if (cust.bodyKit) {
            chips.push(`<span class="admin-swatch-chip">Kit: ${escapeHtml(cust.bodyKit.name)}</span>`);
        }
        if (cust.wheels) {
            chips.push(`<span class="admin-swatch-chip">Wheels: ${escapeHtml(cust.wheels.name)}</span>`);
        }
        if (cust.wrap) {
            chips.push(`<span class="admin-swatch-chip"><span class="admin-swatch-dot" style="background:${escapeHtml(cust.wrap.hex || '#e2e8f0')};"></span>Wrap: ${escapeHtml(cust.wrap.name)}</span>`);
        }
        return chips.join('');
    }

    function renderRequests() {
        const all = S.getRequests();
        renderKpis(all);

        const list = filteredRequests();
        const host = document.getElementById('adminRequestsList');
        host.innerHTML = '';

        if (!list.length) {
            host.innerHTML = `<div class="desk-empty">No customer or purchase requests match the current filter.</div>`;
            return;
        }

        list.forEach((req) => {
            const card = document.createElement('article');
            card.className = 'admin-req-card';
            card.dataset.reqId = req.id;

            const partsSummary = (req.items || []).length
                ? req.items.slice(0, 3).map((i) => `<span class="admin-swatch-chip"><code>${escapeHtml(i.oem)}</code> ×${i.qty} ${escapeHtml(i.make || '')}</span>`).join('')
                : '';

            card.innerHTML = `
                <div class="admin-req-top">
                    <div>
                        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:4px;">
                            <span class="admin-req-id">${escapeHtml(req.id)}</span>
                            <span class="type-badge">${escapeHtml(TYPE_LABELS[req.type] || req.type)}</span>
                            <span class="status-badge ${statusClass(req.status)}">${escapeHtml(req.status)}</span>
                        </div>
                        <div class="admin-req-customer">${escapeHtml(req.customerName)}</div>
                        <div class="admin-req-meta">
                            <span><i class="fas fa-phone"></i> ${escapeHtml(req.phone)}</span>
                            <span><i class="fas fa-envelope"></i> ${escapeHtml(req.email)}</span>
                            <span><i class="fas fa-clock"></i> ${escapeHtml(formatDate(req.createdAt))}</span>
                        </div>
                    </div>
                    <div class="admin-req-actions">
                        <button type="button" class="btn btn-ghost btn-sm" data-inspect><i class="fas fa-eye"></i><span>Inspect</span></button>
                        <button type="button" class="icon-btn" data-status-menu aria-label="Change status" aria-haspopup="menu" aria-expanded="false">
                            <i class="fas fa-ellipsis-h"></i>
                        </button>
                    </div>
                </div>
                ${req.vehicle ? `<div style="font-size:0.86rem;color:var(--text-primary);"><i class="fas fa-car" style="color:var(--accent-primary);margin-right:6px;"></i><strong>${escapeHtml(req.vehicle.name)}</strong> · ${escapeHtml(req.vehicle.stockCode || '')}</div>` : ''}
                ${req.vin ? `<div style="font-size:0.84rem;"><strong>VIN:</strong> <code style="color:var(--accent-primary);">${escapeHtml(req.vin)}</code> ${req.fileName ? `· File: ${escapeHtml(req.fileName)}` : ''}</div>` : ''}
                ${req.notes ? `<div style="font-size:0.84rem;color:var(--text-secondary);">${escapeHtml(req.notes)}</div>` : ''}
                <div class="admin-req-summary">
                    ${renderCustomSwatches(req.customization)}
                    ${partsSummary}
                </div>
                <div class="admin-req-footer">
                    <span class="admin-total tabular-nums">${req.total > 0 ? formatPrice(req.total) : 'Inquiry / Quote Pending'}</span>
                    <button type="button" class="m-hold-btn m-hold-btn--compact" data-hold-delete>
                        <span class="m-hold-fill"></span>
                        <span class="m-hold-content"><i class="fas fa-trash-alt"></i><span class="m-hold-text">Hold Remove</span></span>
                    </button>
                </div>`;

            host.appendChild(card);

            card.querySelector('[data-inspect]').addEventListener('click', () => openInspector(req.id));

            const menuBtn = card.querySelector('[data-status-menu]');
            menuBtn.addEventListener('click', () => {
                M.openOriginMenu(menuBtn, STATUSES.map((st) => ({
                    label: `Mark: ${st}`,
                    selected: req.status === st,
                    icon: req.status === st ? 'fas fa-check' : 'far fa-circle',
                    onClick: async () => {
                        try {
                            await S.updateRequest(req.id, { status: st });
                            toast.push({ title: 'Status updated', desc: `${req.id} | ${st}`, type: 'success' });
                        } catch (error) {
                            toast.push({ title: 'Could not update status', desc: error.message, type: 'danger' });
                        }
                    }
                })));
            });

            M.attachHoldToConfirm(card.querySelector('[data-hold-delete]'), {
                holdingLabel: 'Hold…',
                confirmedLabel: 'Deleted',
                onConfirm: () => {
                    M.collapseAndRemove(card, {
                        focusFallback: document.getElementById('adminSearchInput'),
                        onDone: async () => {
                            try {
                                await S.deleteRequest(req.id);
                                renderKpis(S.getRequests());
                                toast.push({ title: 'Request removed', desc: `${req.id} deleted from console.`, type: 'danger' });
                            } catch (error) {
                                toast.push({ title: 'Could not remove request', desc: error.message, type: 'danger' });
                                renderRequests();
                            }

                        }
                    });
                }
            });
        });
    }

    function openInspector(reqId) {
        const req = S.getRequests().find((r) => r.id === reqId);
        if (!req) return;

        document.getElementById('adminDetailTitle').textContent = `${req.id} — ${req.customerName}`;
        const body = document.getElementById('adminDetailBody');
        const foot = document.getElementById('adminDetailFoot');

        let custHtml = '';
        if (req.customization) {
            const entries = [
                ['Ambient Lighting', req.customization.ambientLight],
                ['Seat Style', req.customization.seatStyle],
                ['Seat Material', req.customization.seatMaterial],
                ['Seat Color', req.customization.seatColor],
                ['Screen Upgrade', req.customization.screen],
                ['Body Kit (Local Tuning)', req.customization.bodyKit],
                ['Alloy Wheels', req.customization.wheels],
                ['Paint / Wrap Finish', req.customization.wrap],
                ['Lighting / Stance', req.customization.stance]
            ].filter(([, v]) => !!v);
            custHtml = `
                <h4 style="font-family:'Space Grotesk',sans-serif;font-size:0.92rem;">Customization Manifest</h4>
                <div class="admin-manifest-grid">
                    ${entries.map(([k, v]) => `
                        <div class="admin-manifest-item">
                            <strong>${escapeHtml(k)}</strong>
                            <span style="display:inline-flex;align-items:center;gap:6px;">
                                ${v.hex ? `<span class="admin-swatch-dot" style="background:${escapeHtml(v.hex)};"></span>` : ''}
                                ${escapeHtml(v.name)} ${v.price ? `(${formatPrice(v.price)})` : ''}
                            </span>
                        </div>`).join('')}
                </div>`;
        }

        let itemsHtml = '';
        if ((req.items || []).length) {
            itemsHtml = `
                <h4 style="font-family:'Space Grotesk',sans-serif;font-size:0.92rem;">OEM Parts Line Items</h4>
                <div style="display:flex;flex-direction:column;gap:8px;">
                    ${req.items.map((i) => `
                        <div class="admin-manifest-item" style="display:flex;justify-content:space-between;align-items:center;gap:10px;">
                            <div>
                                <strong>${escapeHtml(i.make || 'OEM')} · ${escapeHtml(i.oem)}</strong>
                                ${escapeHtml(i.name)} (×${i.qty})<br>
                                <span class="desk-hint">${escapeHtml(i.fitment || 'Fitment confirmation pending')} · ${escapeHtml(i.availability || 'Availability pending')}</span>
                            </div>
                            <span class="tabular-nums" style="font-weight:700;">${i.unitPrice ? formatPrice(i.unitPrice * i.qty) : 'Quote pending'}</span>
                        </div>`).join('')}
                </div>`;
        }

        const attachmentHtml = req.attachmentPath
            ? '<button type="button" class="btn btn-ghost btn-sm" id="openRequestAttachmentBtn"><i class="fas fa-file-arrow-up"></i><span>Open private attachment</span></button>'
            : '';

        body.innerHTML = `
            <div class="admin-manifest-grid">
                <div class="admin-manifest-item"><strong>Type</strong>${escapeHtml(TYPE_LABELS[req.type] || req.type)}</div>
                <div class="admin-manifest-item"><strong>Status</strong><span class="status-badge ${statusClass(req.status)}">${escapeHtml(req.status)}</span></div>
                <div class="admin-manifest-item"><strong>Phone</strong>${escapeHtml(req.phone)}</div>
                <div class="admin-manifest-item"><strong>Email</strong>${escapeHtml(req.email)}</div>
                ${req.vehicle ? `<div class="admin-manifest-item" style="grid-column:1/-1;"><strong>Vehicle</strong>${escapeHtml(req.vehicle.name)} (${escapeHtml(req.vehicle.stockCode || '')}) — Base ${formatPrice(req.vehicle.basePrice || 0)}</div>` : ''}
                ${req.vin ? `<div class="admin-manifest-item" style="grid-column:1/-1;"><strong>VIN / Logbook</strong>${escapeHtml(req.vin)} ${req.fileName ? `· ${escapeHtml(req.fileName)}` : ''}</div>` : ''}
            </div>
            ${req.notes ? `<div class="admin-manifest-item"><strong>Customer Notes</strong>${escapeHtml(req.notes)}</div>` : ''}
            ${custHtml}
            ${itemsHtml}
            ${attachmentHtml}
            <div>
                <label class="filter-slider-label" for="adminNoteInput" style="margin-bottom:6px;">Internal Admin Notes</label>
                <textarea id="adminNoteInput" class="admin-note-area" placeholder="Add bay assignment, payment ref, or follow-up notes...">${escapeHtml(req.adminNotes || '')}</textarea>
            </div>`;

        foot.innerHTML = `
            <div class="calc-metric-row">
                <span class="calc-metric-label">Total Value</span>
                <span class="calc-metric-val" style="font-size:1.3rem;">${req.total > 0 ? formatPrice(req.total) : 'TBD'}</span>
            </div>
            <button type="button" class="btn btn-primary btn-full" id="saveAdminNoteBtn"><i class="fas fa-save"></i><span>Save Notes &amp; Mark Reviewed</span></button>`;

        document.getElementById('drawerBackdrop').classList.add('is-open');
        document.getElementById('adminDetailDrawer').classList.add('is-open');
        M.applySkeletonHandoff(body, 'drawer', 150);

        body.querySelector('#openRequestAttachmentBtn')?.addEventListener('click', async (event) => {
            const button = event.currentTarget;
            const tab = window.open('about:blank', '_blank');
            if (tab) tab.opener = null;
            button.disabled = true;
            try {
                const url = await S.getAttachmentUrl(req.attachmentPath);
                if (tab) tab.location.href = url;
                else window.location.assign(url);
            } catch (error) {
                tab?.close();
                toast.push({ title: 'Could not open attachment', desc: error.message, type: 'danger' });
            } finally {
                button.disabled = false;
            }
        });

        const saveBtn = foot.querySelector('#saveAdminNoteBtn');
        const prog = M.initProgressButton(saveBtn, { doneText: 'Saved' });
        saveBtn.addEventListener('click', () => {
            prog.start(null, { doneText: 'Saved' }).then(async () => {
                const noteVal = body.querySelector('#adminNoteInput').value;
                const nextStatus = req.status === 'New' ? 'Reviewed' : req.status;
                try {
                    await S.updateRequest(req.id, { adminNotes: noteVal, status: nextStatus });
                    toast.push({ title: 'Notes saved', desc: `${req.id} updated (${nextStatus}).`, type: 'success' });
                } catch (error) {
                    toast.push({ title: 'Could not save notes', desc: error.message, type: 'danger' });
                }
            });
        });
    }

    function closeDrawer() {
        document.getElementById('drawerBackdrop').classList.remove('is-open');
        document.getElementById('adminDetailDrawer').classList.remove('is-open');
    }

    function exportCsv() {
        const rows = S.getRequests();
        const header = ['ID', 'Type', 'Status', 'Created', 'Customer', 'Phone', 'Email', 'Vehicle', 'Total Ksh', 'Customization', 'OEM Items', 'Notes'];
        const csvEscape = (v) => `"${String(v == null ? '' : v).replace(/"/g, '""')}"`;
        const lines = [header.join(',')];
        rows.forEach((r) => {
            const custText = r.customization ? Object.values(r.customization).map((x) => x.name).join(' | ') : '';
            const itemText = (r.items || []).map((i) => `${i.oem} x${i.qty}`).join(' | ');
            lines.push([
                r.id, TYPE_LABELS[r.type] || r.type, r.status, r.createdAt, r.customerName,
                r.phone, r.email, r.vehicle ? r.vehicle.name : '', r.total, custText, itemText, r.notes
            ].map(csvEscape).join(','));
        });
        const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `nyumba-motors-requests-${new Date().toISOString().slice(0, 10)}.csv`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
        toast.push({ title: 'CSV exported', desc: `${rows.length} request records downloaded.`, type: 'success' });
    }

    document.addEventListener('DOMContentLoaded', () => {
        M.initThemeToggle(document.getElementById('themeToggleBtn'));
        M.initSearchExpand(document.getElementById('adminSearch'), {
            onQuery: (q) => {
                searchQuery = q;
                renderRequests();
            }
        });

        M.initPillTabs(document.getElementById('adminFilterTabs'), (val) => {
            filterType = val;
            renderRequests();
        });

        const statusSelect = document.getElementById('adminStatusFilter');
        M.upgradeSelectToOriginMenu(statusSelect, { align: 'end' });
        statusSelect.addEventListener('change', () => {
            filterStatus = statusSelect.value;
            renderRequests();
        });

        document.getElementById('exportCsvBtn').addEventListener('click', exportCsv);
        document.getElementById('closeAdminDrawerBtn').addEventListener('click', closeDrawer);
        document.getElementById('drawerBackdrop').addEventListener('click', closeDrawer);
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && !document.querySelector('.m-origin-menu.is-open')) closeDrawer();
        });

        M.attachHoldToConfirm(document.getElementById('resetDemoHoldBtn'), {
            holdingLabel: 'Hold…',
            confirmedLabel: 'Reset',
            onConfirm: async () => {
                try {
                    await S.clearRequests();
                    toast.push({ title: 'Requests cleared', desc: 'All shared demo requests were removed.', type: 'info' });
                } catch (error) {
                    toast.push({ title: 'Could not clear requests', desc: error.message, type: 'danger' });
                }
            }
        });

        const loginForm = document.getElementById('adminLoginForm');
        const loginError = document.getElementById('adminLoginError');
        loginForm.addEventListener('submit', async (event) => {
            event.preventDefault();
            const button = document.getElementById('adminLoginBtn');
            button.disabled = true;
            button.textContent = 'Signing in...';
            loginError.hidden = true;
            try {
                const response = await fetch('/api/admin/login', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ email: loginForm.elements.email.value.trim(), password: loginForm.elements.password.value })
                });
                const result = await response.json();
                if (!response.ok) throw new Error(result.error || 'Sign in failed.');
                S.setToken(result.access_token);
                await S.loadRequests();
                document.getElementById('adminLogin').hidden = true;
                document.getElementById('adminMain').hidden = false;
                S.startPolling();
                S.onChange(() => renderRequests());
                renderRequests();
            } catch (error) {
                S.setToken('');
                loginError.textContent = error.message;
                loginError.hidden = false;
            } finally {
                button.disabled = false;
                button.textContent = 'Sign in';
            }
        });
    });
})();
