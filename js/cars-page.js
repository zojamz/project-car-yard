/* =========================================================================
   Project Car Yard — Fleet page (/cars)
   Regional ribbon + scrubber, region tabs, search/class/power/era filters,
   sort, pagination, global condition/time/motion controls, vehicle cards
   with procedural scenes, and the detail panel with CarAngleTour +
   fitment tabs (parts / additionals / specs).
   ========================================================================= */
(function () {
    'use strict';

    var M = window.NyumbaMotion || null;
    var toast = M ? M.createToastStack() : { push: function () {} };
    var FLEET = window.NyumbaFleet || { vehicles: [], regions: [], byRegion: {}, flagshipOf: function () { return null; }, getRegion: function () { return null; } };
    var FIT = window.NyumbaFitment || null;
    var STORE = window.NyumbaStore || null;
    var D = window.NyumbaData || { parts: [], additionals: [] };

    function $(s, r) { return (r || document).querySelector(s); }
    function $all(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
    function esc(s) { return M ? M.escapeHtml(s) : String(s == null ? '' : s); }
    function ksh(n) { return M ? M.formatKsh(n) : 'Ksh ' + Number(n || 0).toLocaleString('en-KE'); }
    function debounce(fn, ms) { var t; return function () { var a = arguments, s = this; clearTimeout(t); t = setTimeout(function () { fn.apply(s, a); }, ms); }; }

    var PER_PAGE = 12;
    var state = {
        region: 'all', search: '', vehicleClass: 'all', power: 'all',
        era: 'all', sort: 'region', page: 1,
        globalCondition: 'auto', globalTime: 'auto', motionPaused: false
    };

    /* --------------------------- Scene lifecycle ------------------------- */
    var liveStages = new Map();
    function destroyStage(stage) {
        if (!stage) return;
        try {
            stage.playing = false; stage.visible = false;
            if (stage.pause) stage.pause();
            if (stage.deactivate) stage.deactivate();
            if (stage._ro) stage._ro.disconnect();
            if (stage._stopLoop) stage._stopLoop();
        } catch (e) {}
    }
    function destroyStagesIn(container) {
        if (!container) return;
        $all('canvas', container).forEach(function (cv) {
            if (liveStages.has(cv)) { destroyStage(liveStages.get(cv)); liveStages.delete(cv); }
        });
    }
    function mediaOf(v) {
        var base = (window.NyumbaMedia && window.NyumbaMedia.getVehicleMedia(v)) || {};
        var registry = window.NyumbaUserMedia && window.NyumbaUserMedia.vehicles ? window.NyumbaUserMedia.vehicles : {};
        var user = v && registry[v.slug];
        if (!user) return Object.keys(base).length ? base : null;
        return Object.assign({}, base, user, {
            heroImage: user.heroImage || base.heroImage || null,
            thumbImage: user.heroImage || base.thumbImage || base.heroImage || null,
            angles: Object.assign({}, base.angles || {}, user.angles || {}),
            videos: (Array.isArray(base.videos) ? base.videos : []).concat(Array.isArray(user.videos) ? user.videos : [])
        });
    }
    /* Photo-first stage: verified manifest photo (with credit) replaces the
       procedural canvas; canvas remains the fallback for unmatched models. */
    function stageMediaHtml(v, canvasAttr, labelText) {
        var media = v ? mediaOf(v) : null;
        var label = labelText || (v ? (v.make + ' ' + v.model) : '');
        if (media && (media.heroImage || media.thumbImage)) {
            var credit = media.credit ? '<span class="stage-credit">Photo: ' + esc(media.credit) + (media.license ? ' \u00b7 ' + esc(media.license) : '') + '</span>' : '';
            return '<img class="stage-photo" src="' + esc(media.heroImage || media.thumbImage) + '" alt="' + esc(label) + '" loading="lazy" onerror="this.remove()">' + credit;
        }
        return '<canvas ' + canvasAttr + ' aria-label="' + esc(label) + '"></canvas>';
    }
    function miniScene(canvas, vehicle) {
        if (!canvas || !window.CarSceneStage || !vehicle) return null;
        if (liveStages.has(canvas)) destroyStage(liveStages.get(canvas));
        var conditions = state.globalCondition === 'auto' ? (vehicle.scenes || undefined) : uniqueConditions(vehicle, state.globalCondition);
        var stage = new window.CarSceneStage(canvas, {
            vehicle: vehicle,
            conditions: conditions,
            timeOfDay: state.globalTime === 'night' ? 'night' : 'day',
            autoplay: !state.motionPaused,
            mediaGet: function (v) { return mediaOf(v); }
        });
        liveStages.set(canvas, stage);
        if (state.motionPaused) stage.pause();
        return stage;
    }
    function uniqueConditions(vehicle, cond) {
        var list = (vehicle.scenes || ['city']).slice();
        if (list.indexOf(cond) === -1) list.unshift(cond);
        return [cond].concat(list.filter(function (c) { return c !== cond; }));
    }
    function applyGlobalToStages() {
        liveStages.forEach(function (stage) {
            if (!stage || !stage.vehicle) return;
            stage.conditions = state.globalCondition === 'auto' ?
                stage.vehicle.scenes.slice() : uniqueConditions(stage.vehicle, state.globalCondition);
            stage.stepIndex = 0;
            if (stage._restartStep) stage._restartStep();
            if (state.globalTime !== 'auto') stage.setTimeOfDay(state.globalTime);
            if (state.motionPaused) stage.pause(); else stage.play();
        });
        if (window.SceneBudget) window.SceneBudget.evaluate();
    }

    /* --------------------------- Filtering ------------------------------- */
    function filteredVehicles() {
        var list = (FLEET.vehicles || []).slice();
        var q = state.search.trim().toLowerCase();
        list = list.filter(function (v) {
            if (state.region !== 'all' && v.region !== state.region) return false;
            if (state.vehicleClass !== 'all' && v.vehicleClass !== state.vehicleClass) return false;
            if (state.power !== 'all' && v.powertrain !== state.power) return false;
            if (state.era !== 'all' && v.era !== state.era) return false;
            if (q) {
                var hay = (v.make + ' ' + v.model + ' ' + v.region + ' ' + (v.country || '') + ' ' + v.yearLabel).toLowerCase();
                if (hay.indexOf(q) === -1) return false;
            }
            return true;
        });
        if (state.sort === 'year') list.sort(function (a, b) { return (b.year || 0) - (a.year || 0); });
        else if (state.sort === 'name') list.sort(function (a, b) { return (a.make + a.model).localeCompare(b.make + b.model); });
        else list.sort(function (a, b) { return (a.region + a.make).localeCompare(b.region + b.make); });
        return list;
    }

    /* --------------------------- Ribbon + tabs --------------------------- */
    function renderRibbon() {
        var host = document.getElementById('regionRibbon');
        if (!host) return;
        destroyStagesIn(host);
        host.innerHTML = (FLEET.regions || []).map(function (r) {
            var flag = FLEET.flagshipOf(r.slug);
            var count = (FLEET.byRegion[r.slug] || []).length;
            return '<button type="button" class="ribbon-card' + (state.region === r.slug ? ' is-active' : '') + '" data-region-card="' + esc(r.slug) + '">' +
                '<span class="ribbon-stage">' + (flag ? stageMediaHtml(flag, 'data-ribbon-scene="' + esc(flag.slug) + '"', r.name + ' flagship') : '') + '</span>' +
                '<span class="ribbon-body" style="display:block"><span class="ribbon-name">' + esc(r.name) + '</span>' +
                '<span class="ribbon-meta" style="display:block">' + count + ' vehicles · ' + esc(flag ? flag.make + ' ' + flag.model : '') + '</span></span></button>';
        }).join('');
        $all('canvas[data-ribbon-scene]', host).forEach(function (cv) {
            var slug = cv.getAttribute('data-ribbon-scene');
            var v = slug && FLEET.bySlug ? FLEET.bySlug[slug] : null;
            if (v) miniScene(cv, v);
        });
        $all('[data-region-card]', host).forEach(function (btn) {
            btn.addEventListener('click', function () { selectRegion(btn.getAttribute('data-region-card')); });
        });
    }
    function renderRegionTabs() {
        var host = document.getElementById('regionTabs');
        if (!host) return;
        var allCount = (FLEET.vehicles || []).length;
        var html = '<button type="button" class="region-tab' + (state.region === 'all' ? ' is-active' : '') + '" data-region-tab="all">All · ' + allCount + '</button>';
        (FLEET.regions || []).forEach(function (r) {
            var count = (FLEET.byRegion[r.slug] || []).length;
            html += '<button type="button" class="region-tab' + (state.region === r.slug ? ' is-active' : '') + '" data-region-tab="' + esc(r.slug) + '">' +
                esc(r.name) + ' · ' + count + '</button>';
        });
        host.innerHTML = html;
        $all('[data-region-tab]', host).forEach(function (btn) {
            btn.addEventListener('click', function () { selectRegion(btn.getAttribute('data-region-tab')); });
        });
    }
    function buildScrubber() {
        var host = document.getElementById('regionScrubber');
        if (!host) return;
        var regions = FLEET.regions || [];
        var idx = Math.max(0, regions.findIndex(function (r) { return r.slug === state.region; }));
        host.innerHTML = '<input type="range" min="0" max="' + (regions.length - 1) + '" step="1" value="' + idx + '" aria-label="Scrub regions">' +
            '<div class="scrub-label"><span data-scrub-current>' + esc(state.region === 'all' ? 'All regions' : (FLEET.getRegion(state.region) || {}).name || state.region) + '</span><span>12 regions · drag to browse flagship</span></div>';
        var range = host.querySelector('input[type="range"]');
        range.addEventListener('input', function () {
            var r = regions[parseInt(range.value, 10)];
            var label = host.querySelector('[data-scrub-current]');
            if (label && r) label.textContent = r.name + ' — flagship: ' + ((FLEET.flagshipOf(r.slug) || {}).make || '') + ' ' + ((FLEET.flagshipOf(r.slug) || {}).model || '');
            if (r) selectRegion(r.slug);
        });
    }
    function selectRegion(slug) {
        state.region = slug;
        state.page = 1;
        renderRegionTabs();
        renderRibbonActive();
        buildScrubberLight();
        renderGrid();
    }
    function renderRibbonActive() {
        $all('[data-region-card]').forEach(function (b) {
            b.classList.toggle('is-active', b.getAttribute('data-region-card') === state.region);
        });
    }
    function buildScrubberLight() {
        var host = document.getElementById('regionScrubber');
        if (!host) return;
        var label = host.querySelector('[data-scrub-current]');
        var region = FLEET.getRegion(state.region);
        if (label) label.textContent = state.region === 'all' ? 'All regions' : (region ? region.name : state.region);
        var range = host.querySelector('input[type="range"]');
        if (range) {
            var idx = (FLEET.regions || []).findIndex(function (r) { return r.slug === state.region; });
            if (idx >= 0) range.value = String(idx);
        }
    }

    /* --------------------------- Grid + pagination ----------------------- */
    function matchedLabel(v) {
        return FIT ? FIT.matchedCount(v) : 0;
    }
    function renderGrid() {
        var grid = document.getElementById('carsGrid');
        if (!grid) return;
        destroyStagesIn(grid);
        var list = filteredVehicles();
        var pages = Math.max(1, Math.ceil(list.length / PER_PAGE));
        if (state.page > pages) state.page = pages;
        var slice = list.slice((state.page - 1) * PER_PAGE, state.page * PER_PAGE);
        if (!slice.length) {
            grid.innerHTML = '<div class="car-empty">No vehicles match those filters. Clear the search or pick another region.</div>';
        } else {
            grid.innerHTML = slice.map(function (v) {
                var region = FLEET.getRegion(v.region);
                var saved = STORE && STORE.isWishlist(v.slug);
                return '<article class="car-card">' +
                    '<div class="car-stage">' + stageMediaHtml(v, 'data-car-scene="' + esc(v.slug) + '"') + '</div>' +
                    '<div class="car-body"><div class="car-make">' + esc(v.make) + ' · ' + esc(region ? region.name : v.region) + '</div>' +
                    '<div class="car-model">' + esc(v.model) + '</div>' +
                    '<div class="car-meta"><span>' + esc(v.yearLabel) + '</span><span>' + esc(v.country || '') + '</span><span>' + esc(v.powertrain) + '</span></div>' +
                    '<div class="car-tags"><span class="badge">' + esc(v.vehicleClass.replace(/_/g, ' ')) + '</span>' +
                    '<span class="badge badge--cyan">' + matchedLabel(v) + ' catalog matches</span>' +
                    (v.isVintage ? '<span class="badge">Vintage</span>' : '') + (v.isElectric ? '<span class="badge badge--ok">EV</span>' : '') + '</div></div>' +
                    '<div class="car-foot"><button type="button" class="btn btn-primary btn-sm" data-view-car="' + esc(v.slug) + '">Inspect</button>' +
                    '<button type="button" class="btn btn-ghost btn-sm" data-shortlist-car="' + esc(v.slug) + '" aria-pressed="' + !!saved + '">' +
                    '<i class="fas fa-heart" style="color:' + (saved ? 'var(--danger)' : 'inherit') + '"></i> Save</button></div>' +
                    '</article>';
            }).join('');
            $all('canvas[data-car-scene]', grid).forEach(function (cv) {
                var slug = cv.getAttribute('data-car-scene');
                var v = FLEET.bySlug[slug];
                if (v) miniScene(cv, v);
            });
        }
        renderPagination(pages, list.length);
        bindGridActions(grid);
    }
    function renderPagination(pages, total) {
        var host = document.getElementById('carsPagination');
        if (!host) return;
        var html = '<button type="button" data-page="prev" ' + (state.page <= 1 ? 'disabled' : '') + '>‹ Prev</button>';
        for (var i = 1; i <= pages; i++) {
            if (pages > 9 && i > 2 && i < pages - 1) {
                if (i === 3) html += '<span class="page-info">…</span>';
                continue;
            }
            html += '<button type="button" data-page="' + i + '" class="' + (i === state.page ? 'is-active' : '') + '">' + i + '</button>';
        }
        html += '<button type="button" data-page="next" ' + (state.page >= pages ? 'disabled' : '') + '>Next ›</button>';
        html += '<span class="page-info">Page ' + state.page + ' of ' + pages + ' · ' + total + ' vehicles</span>';
        host.innerHTML = html;
        $all('[data-page]', host).forEach(function (b) {
            b.addEventListener('click', function () {
                var val = b.getAttribute('data-page');
                if (val === 'prev') state.page = Math.max(1, state.page - 1);
                else if (val === 'next') state.page = Math.min(pages, state.page + 1);
                else state.page = parseInt(val, 10);
                renderGrid();
                var grid = document.getElementById('carsGrid');
                if (grid) grid.scrollIntoView({ behavior: 'smooth', block: 'start' });
            });
        });
    }
    function bindGridActions(grid) {
        $all('[data-view-car]', grid).forEach(function (b) {
            b.addEventListener('click', function () { openVehicle(b.getAttribute('data-view-car')); });
        });
        $all('[data-shortlist-car]', grid).forEach(function (b) {
            b.addEventListener('click', function () {
                if (!STORE) return;
                var slug = b.getAttribute('data-shortlist-car');
                var on = STORE.toggleWishlist(slug);
                b.setAttribute('aria-pressed', on ? 'true' : 'false');
                var icon = b.querySelector('i');
                if (icon) icon.style.color = on ? 'var(--danger)' : 'inherit';
                toast.push({ title: on ? 'Saved to shortlist' : 'Removed from shortlist', type: on ? 'success' : 'info' });
            });
        });
    }

    /* --------------------------- Detail panel ---------------------------- */
    var currentTour = null;
    var detailTab = 'parts';
    function openVehicle(slug) {
        var v = FLEET.bySlug[slug];
        if (!v) return;
        var panel = document.getElementById('fleetDetail');
        var region = FLEET.getRegion(v.region);
        var badge = document.getElementById('detailRegion');
        var title = document.getElementById('detailTitle');
        if (badge) badge.textContent = (region ? region.name + ' · ' : '') + (v.country || '');
        if (title) title.textContent = v.make + ' ' + v.model + ' ' + v.yearLabel;
        var viewer = document.getElementById('fleetDetailViewer');
        if (currentTour) { currentTour.destroy(); currentTour = null; }
        if (viewer && window.CarAngleTour) {
            currentTour = window.CarAngleTour.create(viewer, v, {
                condition: state.globalCondition,
                timeOfDay: state.globalTime === 'night' ? 'night' : (state.globalTime === 'day' ? 'day' : 'auto')
            });
            if (state.motionPaused) currentTour.setPlaying(false);
        }
        detailTab = 'parts';
        $all('[data-detail-tab]').forEach(function (b) {
            var on = b.getAttribute('data-detail-tab') === detailTab;
            b.classList.toggle('is-active', on); b.classList.toggle('active', on);
        });
        renderDetailTab(v);
        if (panel) { panel.classList.add('is-open'); document.body.style.overflow = 'hidden'; }
        var closeBtn = document.getElementById('detailClose');
        if (closeBtn) closeBtn.focus();
    }
    function closeVehicle() {
        var panel = document.getElementById('fleetDetail');
        if (panel) panel.classList.remove('is-open');
        document.body.style.overflow = '';
        if (currentTour) { currentTour.destroy(); currentTour = null; }
    }
    function renderDetailTab(v) {
        var host = document.getElementById('fleetDetailContent');
        if (!host) return;
        if (detailTab === 'specs') {
            host.innerHTML =
                '<p>' + esc(v.summary || '') + '</p>' +
                '<table class="detail-specs">' +
                '<tr><th>Engine</th><td>' + esc((v.specs || {}).engine || '—') + '</td></tr>' +
                '<tr><th>Power</th><td>' + esc((v.specs || {}).power || '—') + '</td></tr>' +
                '<tr><th>Transmission</th><td>' + esc((v.specs || {}).transmission || '—') + '</td></tr>' +
                '<tr><th>Seats</th><td>' + esc((v.specs || {}).seats || '—') + '</td></tr>' +
                '<tr><th>Class</th><td>' + esc(v.vehicleClass) + '</td></tr>' +
                '<tr><th>Powertrain</th><td>' + esc(v.powertrain) + ' · ' + esc(v.drivetrain || '') + '</td></tr>' +
                '<tr><th>Era</th><td>' + esc(v.era) + '</td></tr>' +
                '<tr><th>Factory colour</th><td>' + esc(v.factoryColorHex || '—') + '</td></tr>' +
                '</table>' +
                '<p class="d-meta" style="margin-top:12px">Catalogue references only — confirm exact fitment by VIN with the parts desk.</p>';
            return;
        }
        var items = detailTab === 'parts' ? (FIT ? FIT.matchParts(v, 12) : []) : (FIT ? FIT.matchAdditionals(v, 12) : []);
        if (!items.length) {
            host.innerHTML = '<p class="d-meta">No ' + (detailTab === 'parts' ? 'parts' : 'additionals') + ' matched this model in the demo catalogue. Request by VIN from the home page.</p>';
            return;
        }
        host.innerHTML = items.map(function (item) {
            var kind = detailTab === 'parts' ? 'part' : 'additional';
            return '<div class="detail-item"><div class="di-main"><div class="di-name">' + esc(item.name) + '</div>' +
                '<div class="di-meta">' + esc(item.oemCode || item.id) + ' · ' + ksh(item.price) + ' · ' + esc(item.condition || '') + '</div>' +
                (item.desc ? '<div class="di-meta">' + esc(item.desc) + '</div>' : '') + '</div>' +
                '<button type="button" class="btn btn-primary btn-sm" data-add-fleet-item="' + esc(item.id) + '" data-kind="' + kind + '">Add to Quote</button></div>';
        }).join('');
        $all('[data-add-fleet-item]', host).forEach(function (btn) {
            btn.addEventListener('click', function () {
                var id = btn.getAttribute('data-add-fleet-item');
                var kind = btn.getAttribute('data-kind');
                var all = kind === 'part' ? D.parts : D.additionals;
                var found = null;
                (all || []).forEach(function (i) { if (i.id === id) found = i; });
                if (!found) return;
                if (STORE) {
                    STORE.addToCart({ id: found.id, kind: kind, name: found.name, price: found.price, ref: found.oemCode || found.id });
                    toast.push({ title: 'Added to quote list', desc: found.name + ' — ' + ksh(found.price), type: 'success' });
                } else {
                    toast.push({ title: found.name, desc: ksh(found.price) + ' — open the home page Quote drawer to send the request.', type: 'info' });
                }
            });
        });
    }
    function bindDetail() {
        var closeBtn = document.getElementById('detailClose');
        if (closeBtn) closeBtn.addEventListener('click', closeVehicle);
        document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape') closeVehicle(); });
        $all('[data-detail-tab]').forEach(function (btn) {
            btn.addEventListener('click', function () {
                detailTab = btn.getAttribute('data-detail-tab');
                $all('[data-detail-tab]').forEach(function (b) {
                    var on = b === btn;
                    b.classList.toggle('is-active', on); b.classList.toggle('active', on);
                });
                var title = document.getElementById('detailTitle');
                /* slug lookup from current vehicle stored on panel */
                var panel = document.getElementById('fleetDetail');
                var slug = panel && panel.dataset.slug;
                if (slug && FLEET.bySlug[slug]) renderDetailTab(FLEET.bySlug[slug]);
            });
        });
        /* remember open slug for tab rendering */
        var origOpen = openVehicle;
        openVehicle = function (slug) {
            var panel = document.getElementById('fleetDetail');
            if (panel) panel.dataset.slug = slug;
            origOpen(slug);
        };
    }

    /* --------------------------- Toolbar wiring -------------------------- */
    function bindToolbar() {
        var search = document.getElementById('fleetSearch');
        if (search) search.addEventListener('input', debounce(function () {
            state.search = search.value; state.page = 1; renderGrid();
        }, 150));
        document.addEventListener('keydown', function (ev) {
            if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'k') {
                ev.preventDefault();
                if (search) search.focus();
            }
        });
        var cls = document.getElementById('classFilter');
        if (cls) cls.addEventListener('change', function () { state.vehicleClass = cls.value; state.page = 1; renderGrid(); });
        var pow = document.getElementById('powerFilter');
        if (pow) pow.addEventListener('change', function () { state.power = pow.value; state.page = 1; renderGrid(); });
        var era = document.getElementById('eraFilter');
        if (era) era.addEventListener('change', function () { state.era = era.value; state.page = 1; renderGrid(); });
        var sort = document.getElementById('sortFilter');
        if (sort) sort.addEventListener('change', function () { state.sort = sort.value; state.page = 1; renderGrid(); });
        var gCond = document.getElementById('globalCondition');
        if (gCond) gCond.addEventListener('change', function () {
            state.globalCondition = gCond.value;
            applyGlobalToStages();
            if (currentTour) currentTour.setCondition(gCond.value);
        });
        var gTime = document.getElementById('globalTime');
        if (gTime) gTime.addEventListener('change', function () {
            state.globalTime = gTime.value;
            applyGlobalToStages();
            if (currentTour && gTime.value !== 'auto') currentTour.setTimeOfDay(gTime.value);
        });
        var gMotion = document.getElementById('globalMotion');
        if (gMotion) gMotion.addEventListener('click', function () {
            state.motionPaused = !state.motionPaused;
            gMotion.textContent = state.motionPaused ? 'Resume Motion' : 'Pause Motion';
            gMotion.classList.toggle('is-paused', state.motionPaused);
            applyGlobalToStages();
            if (currentTour) currentTour.setPlaying(!state.motionPaused);
        });
        var burger = document.getElementById('fleetMenuToggle');
        var menu = document.getElementById('fleetNavMenu');
        if (burger && menu) burger.addEventListener('click', function () {
            var open = menu.classList.toggle('is-open');
            burger.setAttribute('aria-expanded', open ? 'true' : 'false');
        });
    }

    /* --------------------------- Init ------------------------------------ */
    function init() {
        var params = new URLSearchParams(window.location.search);
        var regionParam = params.get('region');
        if (regionParam && FLEET.getRegion(regionParam)) state.region = regionParam;
        var mediaCount = document.getElementById('fleetMediaCount');
        if (mediaCount && window.NyumbaMedia) mediaCount.textContent = String(window.NyumbaMedia.verifiedPhotoCount());
        renderRegionTabs();
        renderRibbon();
        buildScrubber();
        bindToolbar();
        bindDetail();
        renderGrid();
        if (M) { M.initPillTabs(document.getElementById('regionTabs')); }
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
    else init();

    window.NyumbaCarsPage = { selectRegion: selectRegion, openVehicle: function (s) { openVehicle(s); }, closeVehicle: closeVehicle, state: state };
})();
