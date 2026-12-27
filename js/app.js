/* =========================================================================
   Project Car Yard — Storefront app (home)
   Inventory + parts catalogue filtering, detail/cart/wishlist drawers,
   VIN fitment + logbook upload, finance calculator, yard desk, guided
   parts finder, header search. State via NyumbaStore; motion via
   NyumbaMotion / NyumbaMotionPrimitives; scenes via CarSceneStage.
   ========================================================================= */
(function () {
    'use strict';

    var M = window.NyumbaMotion;
    var toast = M ? M.createToastStack() : { push: function (o) { console.log(o); } };
    var D = window.NyumbaData || { parts: [], additionals: [], inventory: [] };
    var FLEET = window.NyumbaFleet || { vehicles: [], bySlug: {}, flagshipOf: function () { return null; } };
    var FIT = window.NyumbaFitment || null;
    var STORE = window.NyumbaStore;

    function $(sel, root) { return (root || document).querySelector(sel); }
    function $all(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
    function esc(s) { return M ? M.escapeHtml(s) : String(s == null ? '' : s); }
    function ksh(n) { return M ? M.formatKsh(n) : 'Ksh ' + Number(n || 0).toLocaleString('en-KE'); }
    function debounce(fn, ms) {
        var t = null;
        return function () { var args = arguments, self = this; clearTimeout(t); t = setTimeout(function () { fn.apply(self, args); }, ms); };
    }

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
        } catch (e) { /* already torn down */ }
    }
    function destroyStagesIn(container) {
        if (!container) return;
        $all('canvas', container).forEach(function (cv) {
            if (liveStages.has(cv)) { destroyStage(liveStages.get(cv)); liveStages.delete(cv); }
        });
    }
    function mediaOf(v) { return (window.NyumbaMedia && window.NyumbaMedia.getVehicleMedia(v)) || null; }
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
        var stage = new window.CarSceneStage(canvas, {
            vehicle: vehicle,
            mediaGet: function (v) { return (window.NyumbaMedia && window.NyumbaMedia.getVehicleMedia(v)) || null; }
        });
        liveStages.set(canvas, stage);
        return stage;
    }
    function vehicleForSlug(slug) {
        if (!slug) return null;
        if (FLEET.bySlug && FLEET.bySlug[slug]) return FLEET.bySlug[slug];
        var all = FLEET.vehicles || D.vehicles || [];
        for (var i = 0; i < all.length; i++) if (all[i].slug === slug) return all[i];
        return null;
    }
    function pseudoVehicle(item) {
        var v = vehicleForSlug(item.vehicleSlug);
        if (v) return v;
        return {
            slug: item.vehicleSlug || item.id, make: item.make, model: item.model,
            yearLabel: item.yearLabel || item.year || '', vehicleClass: item.vehicleClass || 'sedan',
            silhouette: item.silhouette || 'sedan', powertrain: item.powertrain || 'ICE',
            factoryColorHex: item.factoryColorHex || '#1E232A', scenes: ['city', 'suburban', 'countryside', 'highway', 'coastal']
        };
    }

    /* --------------------------- Stats + hero ---------------------------- */
    (function initHeroStats() {
        var sold = document.getElementById('statCarsSold');
        if (sold && FLEET.vehicles) sold.textContent = String(FLEET.vehicles.length || 326);
        var inStock = document.getElementById('statPartsInStock');
        if (inStock && D.parts) {
            var n = D.parts.filter(function (p) { return p.stock > 0; }).length;
            inStock.textContent = String(n || D.parts.length);
        }
        if (window.NyumbaHomeHero && window.NyumbaHomeHero.refreshMatchedCount) window.NyumbaHomeHero.refreshMatchedCount();
    })();

    /* --------------------------- Drawers --------------------------------- */
    var backdrop = document.getElementById('drawerBackdrop');
    var cartDrawer = document.getElementById('cartDrawer');
    var detailDrawer = document.getElementById('detailDrawer');
    var detailStage = null;

    function openDrawer(drawer) {
        if (backdrop) backdrop.classList.add('is-open');
        if (drawer) drawer.classList.add('is-open');
        document.body.style.overflow = 'hidden';
        var closeBtn = drawer ? drawer.querySelector('[data-close-drawer], .icon-btn') : null;
        if (closeBtn) closeBtn.focus();
    }
    function closeDrawers() {
        [cartDrawer, detailDrawer].forEach(function (d) { if (d) d.classList.remove('is-open'); });
        if (backdrop) backdrop.classList.remove('is-open');
        document.body.style.overflow = '';
        if (detailStage) { destroyStage(detailStage); detailStage = null; }
    }
    if (backdrop) backdrop.addEventListener('click', closeDrawers);
    $all('[data-close-drawer]').forEach(function (b) { b.addEventListener('click', closeDrawers); });
    document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape') closeDrawers(); });

    function openDetail(title, bodyHtml, footHtml) {
        var t = document.getElementById('detailDrawerTitle');
        var b = document.getElementById('detailDrawerBody');
        var f = document.getElementById('detailDrawerFoot');
        if (detailStage) { destroyStage(detailStage); detailStage = null; }
        if (t) t.textContent = title || 'Details';
        if (b) b.innerHTML = bodyHtml || '';
        if (f) f.innerHTML = footHtml || '';
        openDrawer(detailDrawer);
        return b;
    }

    /* --------------------------- Wishlist heart -------------------------- */
    function heartHtml(id) {
        var on = STORE && STORE.isWishlist(id);
        return '<button type="button" class="btn btn-ghost icon-toggle-btn" data-action="wishlist" data-id="' + esc(id) + '" aria-pressed="' + !!on + '" aria-label="Save to shortlist"><i class="fas fa-heart" style="color:' + (on ? 'var(--danger)' : 'inherit') + '"></i></button>';
    }
    function paintHearts() {
        if (!STORE) return;
        $all('[data-action="wishlist"]').forEach(function (btn) {
            var on = STORE.isWishlist(btn.getAttribute('data-id'));
            btn.setAttribute('aria-pressed', on ? 'true' : 'false');
            var icon = btn.querySelector('i');
            if (icon) icon.style.color = on ? 'var(--danger)' : 'inherit';
        });
    }

    /* --------------------------- Featured vehicles ----------------------- */
    function renderArrivals() {
        var track = document.getElementById('arrivalsTrack');
        if (!track) return;
        destroyStagesIn(track);
        var featured = [];
        (FLEET.regions || []).forEach(function (r) {
            var v = FLEET.flagshipOf(r.slug);
            if (v) featured.push(v);
        });
        if (!featured.length) featured = (FLEET.vehicles || []).slice(0, 12);
        track.innerHTML = featured.map(function (v) {
            var region = FLEET.getRegion ? FLEET.getRegion(v.region) : null;
            return '<article class="showcase-card">' +
                '<div class="sc-stage">' + stageMediaHtml(v, 'data-mini-scene="' + esc(v.slug) + '"') + '</div>' +
                '<div class="sc-body"><div class="sc-make">' + esc(v.make) + ' · ' + esc(region ? region.name : v.region) + '</div>' +
                '<div class="sc-model">' + esc(v.model) + '</div>' +
                '<div class="sc-meta"><span>' + esc(v.yearLabel) + '</span><span>' + esc(v.powertrain) + '</span><span>' + esc(v.specs && v.specs.power || '') + '</span></div></div>' +
                '<div class="sc-actions"><button type="button" class="btn btn-ghost btn-sm" data-action="view-vehicle" data-slug="' + esc(v.slug) + '">Inspect</button>' + heartHtml(v.slug) + '</div>' +
                '</article>';
        }).join('');
        $all('canvas[data-mini-scene]', track).forEach(function (cv) {
            miniScene(cv, vehicleForSlug(cv.getAttribute('data-mini-scene')));
        });
        if (window.NyumbaInitCarousels) window.NyumbaInitCarousels(document);
    }

    /* --------------------------- Inventory ------------------------------- */
    var invState = { make: 'all', price: 'all', year: 'all', sort: 'featured', inStock: false, warranty: false, refurbished: false, maxPrice: 1600000, maxMileage: 100000 };
    function invFiltered() {
        var list = (D.inventory || []).slice();
        list = list.filter(function (item) {
            if (invState.make !== 'all' && item.make !== invState.make) return false;
            if (invState.inStock && !item.inStock) return false;
            if (invState.warranty && !item.warranty) return false;
            if (invState.refurbished && item.condition === 'New') return false;
            if (item.price > invState.maxPrice) return false;
            if (item.mileage > invState.maxMileage) return false;
            if (invState.price !== 'all') {
                if (invState.price === '1300000+') { if (item.price < 1300000) return false; }
                else { var p = invState.price.split('-'); if (item.price < +p[0] || item.price > +p[1]) return false; }
            }
            if (invState.year !== 'all') {
                var y = invState.year.split('-').map(Number);
                var yr = item.year || parseInt(item.yearLabel, 10) || 0;
                if (yr < y[0] || yr > y[1]) return false;
            }
            return true;
        });
        if (invState.sort === 'price-asc') list.sort(function (a, b) { return a.price - b.price; });
        if (invState.sort === 'price-desc') list.sort(function (a, b) { return b.price - a.price; });
        if (invState.sort === 'mileage-asc') list.sort(function (a, b) { return a.mileage - b.mileage; });
        return list;
    }
    function stockBadge(on, label) {
        return '<span class="badge ' + (on ? 'badge--ok' : 'badge--out') + '"><span class="dot ' + (on ? 'dot--ok' : 'dot--out') + '"></span>' + label + '</span>';
    }
    function renderInventory() {
        var grid = document.getElementById('carsGrid');
        if (!grid) return;
        destroyStagesIn(grid);
        var list = invFiltered();
        if (!list.length) {
            grid.innerHTML = '<div class="car-empty" style="grid-column:1/-1;text-align:center;padding:48px;border:1px dashed var(--rule-strong);border-radius:var(--r-card);color:var(--graphite-muted);font-family:var(--font-mono)">No sample vehicles match those filters. Widen the budget or mileage.</div>';
            return;
        }
        grid.innerHTML = list.map(function (item) {
            return '<article class="inv-card">' +
                '<div class="inv-stage">' + stageMediaHtml(vehicleForSlug(item.vehicleSlug), 'data-inv-scene="' + esc(item.vehicleSlug) + '"', item.make + ' ' + item.model) + '</div>' +
                '<div class="inv-body"><div class="inv-make">' + esc(item.make) + '</div>' +
                '<div class="inv-model">' + esc(item.model) + ' <span class="mono-sm">' + esc(item.yearLabel) + '</span></div>' +
                '<div class="inv-meta"><span>' + esc(item.condition) + '</span><span>' + M.formatNum(item.mileage) + ' km</span><span>' + esc(item.region || '') + '</span></div>' +
                '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:9px">' + stockBadge(item.inStock, item.inStock ? 'Sample available' : 'Awaiting stock') +
                (item.warranty ? '<span class="badge badge--cyan">Sample warranty</span>' : '') + '</div></div>' +
                '<div class="inv-foot"><span class="inv-price">' + ksh(item.price) + '</span><span class="badge">' + esc(item.id) + '</span></div>' +
                '<div class="inv-actions"><button type="button" class="btn btn-ghost btn-sm" data-action="view-inventory" data-slug="' + esc(item.vehicleSlug) + '">Details</button>' +
                '<button type="button" class="btn btn-primary btn-sm" data-action="reserve" data-slug="' + esc(item.vehicleSlug) + '">Reserve</button>' + heartHtml(item.vehicleSlug) + '</div>' +
                '</article>';
        }).join('');
        $all('canvas[data-inv-scene]', grid).forEach(function (cv) {
            miniScene(cv, vehicleForSlug(cv.getAttribute('data-inv-scene')));
        });
        paintHearts();
    }
    function bindInventoryFilters() {
        var make = document.getElementById('makeFilter');
        if (make) {
            var seen = {};
            (D.inventory || []).forEach(function (i) { seen[i.make] = true; });
            Object.keys(seen).sort().forEach(function (mk) {
                if (!make.querySelector('option[value="' + mk + '"]')) {
                    var o = document.createElement('option'); o.value = mk; o.textContent = mk; make.appendChild(o);
                }
            });
            make.addEventListener('change', function () { invState.make = make.value; renderInventory(); });
        }
        var price = document.getElementById('priceFilter');
        if (price) price.addEventListener('change', function () { invState.price = price.value; renderInventory(); });
        var year = document.getElementById('yearFilter');
        if (year) year.addEventListener('change', function () { invState.year = year.value; renderInventory(); });
        var sort = document.getElementById('carSortFilter');
        if (sort) sort.addEventListener('change', function () { invState.sort = sort.value; renderInventory(); });
        [['carInStockToggle', 'inStock'], ['carWarrantyToggle', 'warranty'], ['carConditionToggle', 'refurbished']].forEach(function (pair) {
            var el = document.getElementById(pair[0]);
            if (el) el.addEventListener('change', function () { invState[pair[1]] = el.checked; renderInventory(); });
        });
        if (M) {
            M.bindSlider(document.getElementById('carMaxPriceSlider'), function (v) { return ksh(v); }, function (v) { invState.maxPrice = v; renderInventory(); });
            M.bindSlider(document.getElementById('carMaxMileageSlider'), function (v) { return M.formatNum(v) + ' km'; }, function (v) { invState.maxMileage = v; renderInventory(); });
        }
    }

    /* --------------------------- Parts catalogue ------------------------- */
    var partState = { category: 'all', condition: 'all', inStock: false, oem: false, newOnly: false, warranty: false, vehicle: 'all', sort: 'featured', maxPrice: 70000 };
    function partIcon(part) {
        var tags = (part.fitmentTags || []).join(' ');
        if (tags.indexOf('brake') !== -1) return 'fa-compact-disc';
        if (tags.indexOf('suspension') !== -1) return 'fa-compress-arrows-alt';
        if (tags.indexOf('ev') !== -1) return 'fa-battery-full';
        if (tags.indexOf('lighting') !== -1) return 'fa-lightbulb';
        if (tags.indexOf('filter') !== -1) return 'fa-filter';
        if (tags.indexOf('transmission') !== -1) return 'fa-gears';
        if (tags.indexOf('electrical') !== -1) return 'fa-bolt';
        if (tags.indexOf('body') !== -1) return 'fa-car-side';
        if (tags.indexOf('cooling') !== -1) return 'fa-temperature-low';
        return 'fa-gears';
    }
    function partsFiltered() {
        var list = (D.parts || []).slice();
        list = list.filter(function (p) {
            if (partState.category !== 'all' && p.category !== partState.category) return false;
            if (partState.condition !== 'all' && p.condition !== partState.condition) return false;
            if (partState.inStock && !(p.stock > 0)) return false;
            if (partState.oem && p.oem !== 'OEM') return false;
            if (partState.newOnly && p.condition !== 'New') return false;
            if (partState.warranty && !p.warranty) return false;
            if (p.price > partState.maxPrice) return false;
            if (partState.vehicle !== 'all') {
                var v = vehicleForSlug(partState.vehicle);
                if (!v || (v.compatiblePartTags || []).indexOf(p.fitmentTags[0]) === -1) {
                    if (!v || p.make !== v.make) return false;
                }
            }
            return true;
        });
        if (partState.sort === 'price-asc') list.sort(function (a, b) { return a.price - b.price; });
        if (partState.sort === 'price-desc') list.sort(function (a, b) { return b.price - a.price; });
        if (partState.sort === 'stock-desc') list.sort(function (a, b) { return (b.stock || 0) - (a.stock || 0); });
        return list;
    }
    function partCardHtml(part) {
        var stockCls = part.stock > 20 ? 'badge--ok' : part.stock > 0 ? 'badge--low' : 'badge--out';
        return '<article class="part-card">' +
            '<div class="pc-plate"><i class="fas ' + partIcon(part) + '" aria-hidden="true"></i></div>' +
            '<div class="pc-body"><span class="badge">' + esc(part.category) + '</span> <span class="badge badge--cyan">' + esc(part.oem) + '</span>' +
            '<div class="pc-name">' + esc(part.name) + '</div>' +
            '<div class="pc-meta">OEM ' + esc(part.oemCode || '—') + ' · ' + esc(part.id) + '</div>' +
            '<p class="pc-desc">' + esc(part.desc || '') + '</p>' +
            '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px"><span class="badge ' + stockCls + '">' + part.stock + ' in stock</span>' +
            '<span class="badge">' + esc(part.condition) + '</span>' + (part.warranty ? '<span class="badge badge--ok">Warranty</span>' : '') + '</div></div>' +
            '<div class="pc-foot"><span class="pc-price">' + ksh(part.price) + '</span><span class="pc-meta">' + esc(part.make || '') + '</span></div>' +
            '<div class="pc-actions"><button type="button" class="btn btn-primary btn-sm" data-action="add-cart" data-kind="part" data-id="' + esc(part.id) + '">Add to Quote</button>' +
            '<button type="button" class="btn btn-ghost btn-sm" data-action="view-part" data-id="' + esc(part.id) + '">Details</button>' + heartHtml(part.id) + '</div>' +
            '</article>';
    }
    function renderParts() {
        var grid = document.getElementById('partsGrid');
        if (!grid) return;
        var list = partsFiltered();
        grid.innerHTML = list.length ? list.map(partCardHtml).join('') :
            '<div style="grid-column:1/-1;text-align:center;padding:44px;border:1px dashed var(--rule-strong);border-radius:var(--r-card);color:var(--graphite-muted);font-family:var(--font-mono)">No parts match those filters.</div>';
        paintHearts();
    }
    function renderFeaturedParts() {
        var track = document.getElementById('featuredPartsTrack');
        if (!track) return;
        var featured = (D.parts || []).slice().sort(function (a, b) {
            var score = function (p) { return (p.category === 'Service Kits' ? 2 : 0) + (p.oem === 'OEM' ? 1 : 0); };
            return score(b) - score(a) || b.price - a.price;
        }).slice(0, 8);
        track.innerHTML = featured.map(function (p) {
            return '<div style="flex:0 0 280px">' + partCardHtml(p) + '</div>';
        }).join('');
        paintHearts();
        if (window.NyumbaInitCarousels) window.NyumbaInitCarousels(document);
    }
    function bindPartFilters() {
        var catTabs = document.getElementById('partsCategoryTabs');
        if (catTabs && M) M.initPillTabs(catTabs, function (v) { partState.category = v; renderParts(); });
        var condTabs = document.getElementById('partsConditionTabs');
        if (condTabs && M) M.initPillTabs(condTabs, function (v) { partState.condition = v; renderParts(); });
        [['partInStockToggle', 'inStock'], ['partOemToggle', 'oem'], ['partNewOnlyToggle', 'newOnly'], ['partWarrantyToggle', 'warranty']].forEach(function (pair) {
            var el = document.getElementById(pair[0]);
            if (el) el.addEventListener('change', function () { partState[pair[1]] = el.checked; renderParts(); });
        });
        var veh = document.getElementById('partVehicleFilter');
        if (veh) {
            (FLEET.vehicles || []).slice(0, 326).forEach(function (v) {
                var o = document.createElement('option');
                o.value = v.slug;
                o.textContent = v.make + ' ' + v.model + ' (' + v.yearLabel + ')';
                veh.appendChild(o);
            });
            veh.addEventListener('change', function () { partState.vehicle = veh.value; renderParts(); });
        }
        var sort = document.getElementById('partSortFilter');
        if (sort) sort.addEventListener('change', function () { partState.sort = sort.value; renderParts(); });
        if (M) M.bindSlider(document.getElementById('partMaxPriceSlider'), function (v) { return ksh(v); }, function (v) { partState.maxPrice = v; renderParts(); });
    }

    /* --------------------------- Detail drawer --------------------------- */
    function findPart(id) {
        var all = (D.parts || []).concat(D.additionals || []);
        for (var i = 0; i < all.length; i++) if (all[i].id === id) return all[i];
        return null;
    }
    function specSheetUrl(title, ref) {
        return 'spec-sheet.html?title=' + encodeURIComponent(title || '') + '&reference=' + encodeURIComponent(ref || '');
    }
    function openVehicleDetail(slug, invItem) {
        var v = vehicleForSlug(slug);
        if (!v) return;
        var inv = invItem || null;
        if (!inv) {
            (D.inventory || []).forEach(function (i) { if (i.vehicleSlug === slug) inv = i; });
        }
        var price = inv ? inv.price : 0;
        var parts = FIT ? FIT.matchParts(v, 6) : [];
        var adds = FIT ? FIT.matchAdditionals(v, 4) : [];
        var body =
            '<div class="detail-stage">' + stageMediaHtml(v, 'data-detail-scene', v.make + ' ' + v.model) + '</div>' +
            '<div class="d-meta">' + esc(v.make) + ' · ' + esc(v.model) + ' · ' + esc(v.yearLabel) + ' · ' + esc(v.country || v.region) + '</div>' +
            '<p style="margin-top:10px">' + esc(v.summary || '') + '</p>' +
            '<table class="kv-table">' +
            '<tr><th>Engine</th><td>' + esc(v.specs && v.specs.engine || '—') + '</td></tr>' +
            '<tr><th>Power</th><td>' + esc(v.specs && v.specs.power || '—') + '</td></tr>' +
            '<tr><th>Transmission</th><td>' + esc(v.specs && v.specs.transmission || '—') + '</td></tr>' +
            '<tr><th>Seats</th><td>' + esc(v.specs && v.specs.seats || '—') + '</td></tr>' +
            '<tr><th>Class</th><td>' + esc(v.vehicleClass) + ' · ' + esc(v.powertrain) + ' · ' + esc(v.drivetrain || '') + '</td></tr>' +
            (price ? '<tr><th>Sample price</th><td>' + ksh(price) + ' (demo — confirm live)</td></tr>' : '') +
            '</table>' +
            '<h4 style="margin:18px 0 8px">Matched parts (catalog reference)</h4>' +
            (parts.length ? parts.map(function (p) {
                return '<div class="mini-row"><div><div class="mr-name">' + esc(p.name) + '</div><div class="mr-meta">' + esc(p.oemCode || p.id) + ' · ' + ksh(p.price) + '</div></div>' +
                    '<button type="button" class="btn btn-ghost btn-sm" data-action="add-cart" data-kind="part" data-id="' + esc(p.id) + '">Add</button></div>';
            }).join('') : '<p class="d-meta">No catalog matches — request by VIN.</p>') +
            '<h4 style="margin:16px 0 8px">Model additionals</h4>' +
            (adds.length ? adds.map(function (a) {
                return '<div class="mini-row"><div><div class="mr-name">' + esc(a.name) + '</div><div class="mr-meta">' + ksh(a.price) + ' · ' + esc(a.id) + '</div></div>' +
                    '<button type="button" class="btn btn-ghost btn-sm" data-action="add-cart" data-kind="additional" data-id="' + esc(a.id) + '">Add</button></div>';
            }).join('') : '<p class="d-meta">No additionals listed for this model.</p>');
        var foot =
            '<div class="d-actions">' +
            '<button type="button" class="btn btn-primary" data-action="add-cart-vehicle" data-slug="' + esc(v.slug) + '">Add Vehicle Request</button>' +
            '<button type="button" class="btn btn-ghost" data-action="wishlist" data-id="' + esc(v.slug) + '">Shortlist</button>' +
            '<a class="btn btn-ghost" href="' + specSheetUrl(v.make + ' ' + v.model + ' ' + v.yearLabel, v.id) + '">Spec Sheet</a>' +
            '</div>';
        var el = openDetail(v.make + ' ' + v.model, body, foot);
        var cv = el.querySelector('[data-detail-scene]');
        if (cv) {
            detailStage = miniScene(cv, v);
            if (detailStage && window.SceneBudget && window.SceneBudget.prioritize) window.SceneBudget.prioritize(detailStage);
        }
        paintHearts();
    }
    function openPartDetail(part, isAdditional) {
        if (!part) return;
        var vehicles = (FIT && !isAdditional) ? FIT.vehiclesForPart(part).slice(0, 6) : [];
        var body =
            '<div class="pc-plate" style="border:1px solid var(--rule);border-radius:var(--r-card);margin-bottom:14px"><i class="fas ' + partIcon(part) + '"></i></div>' +
            '<div class="d-meta">' + esc(part.id) + ' · ' + esc(part.category) + ' · ' + esc(part.condition) + '</div>' +
            '<p style="margin-top:10px">' + esc(part.desc || '') + '</p>' +
            '<table class="kv-table">' +
            '<tr><th>OEM / ref</th><td>' + esc(part.oemCode || '—') + ' (' + esc(part.oem || '') + ')</td></tr>' +
            '<tr><th>Make</th><td>' + esc(part.make || '—') + '</td></tr>' +
            '<tr><th>Powertrain</th><td>' + esc(part.powertrain || '—') + '</td></tr>' +
            '<tr><th>Stock (sample)</th><td>' + part.stock + '</td></tr>' +
            '<tr><th>Price</th><td>' + ksh(part.price) + '</td></tr>' +
            (part.vehicleName ? '<tr><th>Matched model</th><td>' + esc(part.vehicleName) + '</td></tr>' : '') +
            '</table>' +
            (vehicles.length ? '<h4 style="margin:16px 0 8px">Catalogue-matched vehicles</h4><p class="d-meta">' +
                vehicles.map(function (v) { return esc(v.make + ' ' + v.model + ' ' + v.yearLabel); }).join(' · ') +
                '<br>Final fitment confirmed by VIN.</p>' : '');
        var kind = isAdditional ? 'additional' : 'part';
        var foot =
            '<div class="d-actions">' +
            '<button type="button" class="btn btn-primary" data-action="add-cart" data-kind="' + kind + '" data-id="' + esc(part.id) + '">Add to Quote — ' + ksh(part.price) + '</button>' +
            '<button type="button" class="btn btn-ghost" data-action="add-build" data-kind="' + kind + '" data-id="' + esc(part.id) + '">Add to Build</button>' +
            '<a class="btn btn-ghost" href="' + specSheetUrl(part.name, part.oemCode || part.id) + '">Spec Sheet</a>' +
            '</div>';
        openDetail(part.name, body, foot);
    }

    /* --------------------------- Cart drawer ----------------------------- */
    function customerFromForm() {
        var n = document.getElementById('cartCustomerName');
        var p = document.getElementById('cartCustomerPhone');
        var saved = {};
        try { saved = JSON.parse(localStorage.getItem('nyumba-customer') || '{}'); } catch (e) {}
        return {
            name: (n && n.value.trim()) || saved.name || (document.getElementById('inqName') || {}).value || '',
            phone: (p && p.value.trim()) || saved.phone || (document.getElementById('inqPhone') || {}).value || ''
        };
    }
    function renderCart() {
        var body = document.getElementById('cartDrawerBody');
        var totalEl = document.getElementById('cartTotalOdo');
        var countEl = document.getElementById('cartCount');
        if (!STORE) return;
        var st = STORE.getState();
        if (countEl) countEl.textContent = String(STORE.cartCount());
        if (totalEl) totalEl.textContent = ksh(STORE.cartTotal());
        if (!body) return;
        var saved = {};
        try { saved = JSON.parse(localStorage.getItem('nyumba-customer') || '{}'); } catch (e) {}
        var existingName = document.getElementById('cartCustomerName');
        var existingPhone = document.getElementById('cartCustomerPhone');
        if (existingName && existingName.value.trim()) saved.name = existingName.value;
        if (existingPhone && existingPhone.value.trim()) saved.phone = existingPhone.value;
        var cust =
            '<div class="cart-customer">' +
            '<label>Full name<input type="text" id="cartCustomerName" autocomplete="name" placeholder="Your full name" value="' + esc(saved.name || '') + '"></label>' +
            '<label>Phone / WhatsApp<input type="tel" id="cartCustomerPhone" autocomplete="tel" placeholder="+254 ..." value="' + esc(saved.phone || '') + '"></label>' +
            '</div>';
        if (!st.cart.length) {
            body.innerHTML = cust + '<div class="cart-empty">Your quote list is empty.<br>Add parts or a vehicle request to begin.</div>';
            return;
        }
        body.innerHTML = cust + st.cart.map(function (item) {
            return '<div class="cart-row"><div class="cr-thumb" style="display:grid;place-items:center;color:var(--graphite-muted)"><i class="fas ' + (item.kind === 'vehicle' ? 'fa-car' : 'fa-gears') + '"></i></div>' +
                '<div class="cr-main"><div class="cr-name">' + esc(item.name) + '</div>' +
                '<div class="cr-meta">' + esc(item.id) + (item.note ? ' · ' + esc(item.note) : '') + '</div>' +
                '<div class="cr-meta">' + ksh(item.price) + ' each</div></div>' +
                '<div><div class="cr-qty"><button type="button" data-cart-dec="' + esc(item.id) + '" data-kind="' + esc(item.kind) + '" aria-label="Decrease quantity">−</button><span>' + item.qty + '</span><button type="button" data-cart-inc="' + esc(item.id) + '" data-kind="' + esc(item.kind) + '" aria-label="Increase quantity">+</button></div>' +
                '<div class="cr-meta" style="text-align:right;margin-top:4px">' + ksh(item.price * item.qty) + '</div>' +
                '<button type="button" class="btn btn-ghost btn-sm" style="margin-top:4px" data-cart-remove="' + esc(item.id) + '" data-kind="' + esc(item.kind) + '">Remove</button></div></div>';
        }).join('');
        $all('[data-cart-inc]', body).forEach(function (b) {
            b.addEventListener('click', function () {
                var item = findCartItem(b.getAttribute('data-cart-inc'), b.getAttribute('data-kind'));
                if (item) STORE.setCartQty(item.id, item.kind, item.qty + 1);
            });
        });
        $all('[data-cart-dec]', body).forEach(function (b) {
            b.addEventListener('click', function () {
                var item = findCartItem(b.getAttribute('data-cart-dec'), b.getAttribute('data-kind'));
                if (item) STORE.setCartQty(item.id, item.kind, item.qty - 1);
            });
        });
        $all('[data-cart-remove]', body).forEach(function (b) {
            b.addEventListener('click', function () { STORE.removeFromCart(b.getAttribute('data-cart-remove'), b.getAttribute('data-kind')); });
        });
    }
    function findCartItem(id, kind) {
        if (!STORE) return null;
        var found = null;
        STORE.getState().cart.forEach(function (i) { if (i.id === id && i.kind === kind) found = i; });
        return found;
    }
    function submitCartRequest(type) {
        if (!STORE) return;
        var st = STORE.getState();
        if (!st.cart.length) { toast.push({ title: 'Quote list is empty', desc: 'Add a part or vehicle first.', type: 'error' }); return; }
        var cust = customerFromForm();
        if (!cust.name || cust.phone.length < 7) {
            toast.push({ title: 'Name and phone required', desc: 'Add your contact details in the quote drawer.', type: 'error' });
            var n = document.getElementById('cartCustomerName');
            if (n) n.focus();
            return;
        }
        try { localStorage.setItem('nyumba-customer', JSON.stringify(cust)); } catch (e) {}
        var items = st.cart.map(function (i) { return { id: i.id, kind: i.kind, name: i.name, price: i.price, qty: i.qty }; });
        var total = STORE.cartTotal();
        STORE.submitRequest({
            type: type, customerName: cust.name, phone: cust.phone,
            total: total, items: items,
            notes: type === 'quote' ? 'Quote request from quote drawer (' + items.length + ' lines).' : 'Purchase request from quote drawer (' + items.length + ' lines).'
        }).then(function (res) {
            var rec = (res && res.request) || {};
            toast.push({
                title: type === 'quote' ? 'Quote request sent' : 'Purchase request sent',
                desc: (rec.id || 'Logged') + (res.offline ? ' — saved on this device (offline demo).' : ' — the parts desk will confirm fitment, price and availability.'),
                type: 'success'
            });
            STORE.clearCart();
            closeDrawers();
            renderDeskPanels();
            var desk = document.getElementById('desk');
            if (desk) desk.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }).catch(function (err) {
            toast.push({ title: 'Could not send request', desc: err.message, type: 'error' });
        });
    }

    /* --------------------------- Wishlist drawer ------------------------- */
    function resolveWishlistItem(id) {
        var part = findPart(id);
        if (part) return { kind: D.additionals.some(function (a) { return a.id === id; }) ? 'additional' : 'part', item: part };
        var inv = null;
        (D.inventory || []).forEach(function (i) { if (i.vehicleSlug === id) inv = i; });
        if (inv) return { kind: 'vehicle', item: inv, slug: id };
        var v = vehicleForSlug(id);
        if (v) return { kind: 'vehicle', item: v, slug: id };
        return null;
    }
    function openWishlist() {
        var st = STORE ? STORE.getState() : { wishlist: [] };
        if (!st.wishlist.length) {
            openDetail('Shortlist', '<div class="cart-empty">Nothing shortlisted yet.<br>Tap the heart on any vehicle or part.</div>', '');
            return;
        }
        var rows = st.wishlist.map(function (id) {
            var r = resolveWishlistItem(id);
            if (!r) return '';
            var name, meta, price;
            if (r.kind === 'vehicle') {
                var v = vehicleForSlug(r.slug);
                name = v ? (v.make + ' ' + v.model + ' ' + v.yearLabel) : r.slug;
                meta = 'Vehicle model'; price = r.item.price || 0;
            } else {
                name = r.item.name; meta = r.item.oemCode || r.item.id; price = r.item.price || 0;
            }
            return '<div class="mini-row"><div><div class="mr-name">' + esc(name) + '</div><div class="mr-meta">' + esc(meta) + (price ? ' · ' + ksh(price) : '') + '</div></div>' +
                '<div style="display:flex;gap:6px"><button type="button" class="btn btn-ghost btn-sm" data-action="wish-view" data-id="' + esc(id) + '">View</button>' +
                '<button type="button" class="btn btn-ghost btn-sm" data-action="wishlist" data-id="' + esc(id) + '">Remove</button></div></div>';
        }).join('');
        openDetail('Shortlist (' + st.wishlist.length + ')', rows, '');
    }

    /* --------------------------- Global card actions --------------------- */
    document.addEventListener('click', function (ev) {
        var btn = ev.target.closest ? ev.target.closest('[data-action]') : null;
        if (!btn) return;
        var action = btn.getAttribute('data-action');
        var id = btn.getAttribute('data-id');
        var slug = btn.getAttribute('data-slug');
        if (action === 'wishlist') {
            if (!STORE) return;
            var on = STORE.toggleWishlist(id);
            paintHearts();
            toast.push({ title: on ? 'Saved to shortlist' : 'Removed from shortlist', type: on ? 'success' : 'info' });
            if (detailDrawer.classList.contains('is-open') && STORE.getState().wishlist) {
                /* keep drawer in sync if it is the shortlist view */
                var title = document.getElementById('detailDrawerTitle');
                if (title && title.textContent.indexOf('Shortlist') === 0) openWishlist();
            }
            renderDeskPanels();
        } else if (action === 'view-vehicle') {
            openVehicleDetail(slug);
        } else if (action === 'view-inventory') {
            openVehicleDetail(slug);
        } else if (action === 'view-part') {
            var part = findPart(id);
            var isAdd = !!(part && (D.additionals || []).some(function (a) { return a.id === id; }));
            openPartDetail(part, isAdd);
        } else if (action === 'wish-view') {
            var r = resolveWishlistItem(id);
            if (!r) return;
            if (r.kind === 'vehicle') openVehicleDetail(r.slug);
            else openPartDetail(r.item, r.kind === 'additional');
        } else if (action === 'add-cart') {
            var p = findPart(id);
            if (!p || !STORE) return;
            STORE.addToCart({ id: p.id, kind: btn.getAttribute('data-kind') || 'part', name: p.name, price: p.price, ref: p.oemCode || p.id, note: p.oemCode || '' });
            toast.push({ title: 'Added to quote list', desc: p.name + ' — ' + ksh(p.price), type: 'success' });
            renderCart();
        } else if (action === 'add-cart-vehicle') {
            var v = vehicleForSlug(slug);
            if (!v || !STORE) return;
            var inv = null;
            (D.inventory || []).forEach(function (i) { if (i.vehicleSlug === slug) inv = i; });
            STORE.addToCart({ id: 'VEH-' + v.id, kind: 'vehicle', name: v.make + ' ' + v.model + ' ' + v.yearLabel, price: inv ? inv.price : 0, ref: v.slug, note: inv ? 'Sample listing — confirm live unit' : 'Request live quote' });
            toast.push({ title: 'Vehicle request added', desc: v.make + ' ' + v.model, type: 'success' });
            renderCart();
        } else if (action === 'add-build') {
            var bp = findPart(id);
            if (!bp || !STORE) return;
            STORE.addToBuild({ id: bp.id, name: bp.name, ref: bp.oemCode || bp.id, price: bp.price, qty: 1, note: bp.make || '' });
            toast.push({ title: 'Added to saved build', desc: bp.name, type: 'success' });
            renderDeskLists();
        } else if (action === 'reserve') {
            var invItem = null;
            (D.inventory || []).forEach(function (i) { if (i.vehicleSlug === slug) invItem = i; });
            if (invItem && STORE) {
                STORE.addToCart({ id: invItem.id, kind: 'vehicle', name: invItem.make + ' ' + invItem.model + ' ' + invItem.yearLabel, price: invItem.price, ref: invItem.vehicleSlug, note: 'Reservation — deposit via calculator' });
                setCalcVehicle(invItem);
                toast.push({ title: 'Added to quote list', desc: invItem.make + ' ' + invItem.model + ' — ' + ksh(invItem.price), type: 'success' });
                renderCart();
            }
        }
    });

    /* --------------------------- Calculator ------------------------------ */
    var calcVehicle = null;
    function setCalcVehicle(item) {
        calcVehicle = item;
        var nameEl = document.getElementById('calcVehicleName');
        var priceEl = document.getElementById('calcVehiclePrice');
        if (nameEl) nameEl.textContent = item.make + ' ' + item.model + (item.yearLabel ? ' ' + item.yearLabel : '');
        if (priceEl) priceEl.textContent = ksh(item.price);
        recalcFinance();
    }
    function recalcFinance() {
        if (!calcVehicle) return;
        var depEl = document.getElementById('depositPctSlider');
        var termEl = document.getElementById('termMonthsSlider');
        var pct = depEl ? parseFloat(depEl.value) : 30;
        var months = termEl ? parseInt(termEl.value, 10) : 36;
        var price = calcVehicle.price || 0;
        var deposit = price * pct / 100;
        var principal = Math.max(0, price - deposit);
        var r = 0.135 / 12;
        var monthly = principal > 0 && months > 0 ? (principal * r) / (1 - Math.pow(1 + r, -months)) : 0;
        var dEl = document.getElementById('calcDepositOdo');
        var mEl = document.getElementById('calcMonthlyOdo');
        if (dEl) dEl.textContent = ksh(deposit);
        if (mEl) mEl.textContent = ksh(monthly);
    }
    function bindCalculator() {
        var initial = null;
        (D.inventory || []).forEach(function (i) {
            if (!initial && /harrier/i.test(i.model)) initial = i;
        });
        if (!initial) initial = (D.inventory || [])[0] || { make: 'Toyota', model: 'Harrier', yearLabel: '2020', price: 1450000 };
        if (M) {
            M.bindSlider(document.getElementById('depositPctSlider'), function (v) { return v + '%'; }, recalcFinance);
            M.bindSlider(document.getElementById('termMonthsSlider'), function (v) { return v + ' mo'; }, recalcFinance);
        }
        setCalcVehicle(initial);
        var btn = document.getElementById('confirmReservationBtn');
        if (btn) btn.addEventListener('click', function () {
            if (!calcVehicle || !STORE) return;
            var depEl = document.getElementById('depositPctSlider');
            STORE.addToCart({
                id: 'RES-' + (calcVehicle.vehicleSlug || calcVehicle.id), kind: 'vehicle',
                name: calcVehicle.make + ' ' + calcVehicle.model + ' ' + (calcVehicle.yearLabel || ''),
                price: calcVehicle.price, ref: calcVehicle.vehicleSlug || calcVehicle.id,
                note: 'Reservation · deposit ' + (depEl ? depEl.value : '30') + '% indicative'
            });
            toast.push({ title: 'Reservation added to quote list', desc: calcVehicle.make + ' ' + calcVehicle.model + ' — ' + ksh(calcVehicle.price), type: 'success' });
            renderCart();
            openDrawer(cartDrawer);
        });
    }

    /* --------------------------- Yard desk ------------------------------- */
    function dragRowHtml(item, metaParts) {
        return '<div class="drag-row" tabindex="0" aria-grabbed="false" data-id="' + esc(item.id) + '">' +
            '<span class="drag-handle" aria-hidden="true"><i></i><i></i><i></i></span>' +
            '<div class="drag-main"><div class="drag-name">' + esc(item.name) + '</div>' +
            '<div class="drag-meta">' + metaParts.join(' · ') + '</div></div>' +
            '<span class="drag-row-actions">' +
            '<button type="button" data-desk-remove="' + esc(item.id) + '" data-price="' + (item.price || 0) + '">Remove</button>' +
            '</span></div>';
    }
    function renderDeskLists() {
        if (!STORE) return;
        var st = STORE.getState();
        var build = document.getElementById('buildList');
        if (build) {
            build.innerHTML = st.buildList.length ? st.buildList.map(function (i) {
                return dragRowHtml(i, [esc(i.ref || ''), ksh(i.price) + ' × ' + (i.qty || 1), esc(i.note || '')].filter(Boolean));
            }).join('') : '<p class="d-meta">Saved build is empty. Add parts from the catalogue.</p>';
        }
        var pick = document.getElementById('pickQueueList');
        if (pick) {
            pick.innerHTML = st.pickQueue.length ? st.pickQueue.map(function (i) {
                return dragRowHtml(i, [esc(i.bay || ''), esc(i.ref || ''), ksh(i.price || 0)].filter(Boolean));
            }).join('') : '<p class="d-meta">Pick queue is empty.</p>';
        }
        var jobs = document.getElementById('priorityJobsList');
        if (jobs) {
            jobs.innerHTML = st.priorityJobs.length ? st.priorityJobs.map(function (i) {
                return dragRowHtml(i, [esc(i.bay || ''), esc(i.ref || ''), ksh(i.price || 0)].filter(Boolean));
            }).join('') : '<p class="d-meta">No priority jobs.</p>';
        }
        var total = document.getElementById('buildTotalOdo');
        if (total) total.textContent = ksh(STORE.buildTotal());
        bindDeskList(build, 'buildList');
        bindDeskList(pick, 'pickQueue');
        bindDeskList(jobs, 'priorityJobs');
        /* Remove buttons (hold-to-confirm for high-value build lines) */
        $all('[data-desk-remove]').forEach(function (btn) {
            var price = parseFloat(btn.getAttribute('data-price') || '0');
            var id = btn.getAttribute('data-desk-remove');
            var listId = btn.closest('.m-drag-list') ? btn.closest('.m-drag-list').id : '';
            function doRemove() {
                if (!STORE) return;
                if (listId === 'buildList') STORE.removeFromBuild(id);
                else if (listId === 'pickQueueList') removeDeskItem('pickQueue', id);
                else if (listId === 'priorityJobsList') removeDeskItem('priorityJobs', id);
                renderDeskLists();
            }
            if (listId === 'buildList' && price >= 50000 && M) {
                btn.classList.add('m-hold-btn', 'm-hold-btn--sm');
                btn.innerHTML = '<span class="m-hold-fill"></span><span class="m-hold-content">Hold · Remove</span>';
                M.initHoldButton(btn, doRemove, 900);
            } else {
                btn.addEventListener('click', doRemove);
            }
        });
    }
    function removeDeskItem(key, id) {
        if (!STORE) return;
        var st = STORE.getState();
        st[key] = st[key].filter(function (i) { return i.id !== id; });
        STORE.reorderList(key, st[key].map(function (i) { return i.id; }));
    }
    function bindDeskList(listEl, key) {
        if (!listEl || !window.NyumbaMotionPrimitives) return;
        window.NyumbaMotionPrimitives.initDragList(listEl, function (order) {
            if (STORE) STORE.reorderList(key === 'buildList' ? 'buildList' : key, order);
            var total = document.getElementById('buildTotalOdo');
            if (total && STORE && key === 'buildList') total.textContent = ksh(STORE.buildTotal());
        });
    }
    function orderRowHtml(o) {
        var meta = [o.id, o.type, o.status, o.createdAt ? o.createdAt.slice(0, 10) : ''].filter(Boolean).join(' · ');
        return '<div class="mini-row" style="flex-direction:column;align-items:stretch">' +
            '<div style="display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap"><div><div class="mr-name">' + esc(o.customerName || 'Customer') + '</div>' +
            '<div class="mr-meta">' + esc(meta) + '</div>' +
            (o.notes ? '<div class="mr-meta" style="margin-top:3px">' + esc(o.notes) + '</div>' : '') +
            (o.vehicle && o.vehicle.label ? '<div class="mr-meta">Vehicle: ' + esc(o.vehicle.label) + '</div>' : '') +
            '</div><div class="mr-name tabular-nums">' + (o.total ? ksh(o.total) : '') + '</div></div>' +
            '<div class="swipe-actions">' +
            '<button type="button" data-order-dispatch="' + esc(o.id) + '">Dispatch</button>' +
            '<button type="button" data-order-archive="' + esc(o.id) + '">Archive</button>' +
            '<button type="button" data-order-remove="' + esc(o.id) + '">Remove</button>' +
            '<button type="button" data-order-view="' + esc(o.id) + '">View</button>' +
            '</div></div>';
    }
    var lastRemovedOrder = null;
    function renderDeskPanels() {
        if (!STORE) return;
        var st = STORE.getState();
        var ordersHost = document.getElementById('yardOrdersList');
        if (ordersHost) {
            ordersHost.innerHTML = (st.orders.length ? st.orders.map(orderRowHtml).join('') :
                '<p class="d-meta">No yard orders yet. Submitted requests appear here.</p>') +
                (lastRemovedOrder ? '<div class="mini-row"><span>Removed ' + esc(lastRemovedOrder.id) + '</span><button type="button" class="btn btn-ghost btn-sm" id="undoRemoveBtn">Undo</button></div>' : '');
            var undo = document.getElementById('undoRemoveBtn');
            if (undo) undo.addEventListener('click', function () {
                STORE.restoreOrder(lastRemovedOrder);
                lastRemovedOrder = null;
                renderDeskPanels();
            });
            bindOrderActions(ordersHost);
        }
        var quotesHost = document.getElementById('quoteRequestsList');
        if (quotesHost) {
            quotesHost.innerHTML = st.quotes.length ? st.quotes.map(orderRowHtml).join('') :
                '<p class="d-meta">No pending quote requests.</p>';
            bindOrderActions(quotesHost);
        }
        var wishHost = document.getElementById('wishlistRowsList');
        if (wishHost) {
            wishHost.innerHTML = st.wishlist.length ? st.wishlist.map(function (id) {
                var r = resolveWishlistItem(id);
                var name = r ? (r.kind === 'vehicle' ? ((vehicleForSlug(r.slug) || {}).make || '') + ' ' + (((vehicleForSlug(r.slug) || {}).model) || r.slug) : r.item.name) : id;
                return '<div class="mini-row"><div class="mr-name">' + esc(name) + '</div>' +
                    '<div style="display:flex;gap:6px"><button type="button" class="btn btn-ghost btn-sm" data-action="wish-view" data-id="' + esc(id) + '">View</button>' +
                    '<button type="button" class="btn btn-ghost btn-sm" data-action="wishlist" data-id="' + esc(id) + '">Remove</button></div></div>';
            }).join('') : '<p class="d-meta">Shortlist is empty — tap a heart on any card.</p>';
        }
        var archHost = document.getElementById('archivedInquiriesList');
        if (archHost) {
            archHost.innerHTML = st.archivedInquiries.length ? st.archivedInquiries.map(function (i) {
                return '<div class="mini-row"><div><div class="mr-name">' + esc(i.name) + '</div><div class="mr-meta">' + esc(i.ref || '') + ' · ' + esc(i.note || '') + '</div></div></div>';
            }).join('') : '<p class="d-meta">Nothing archived.</p>';
        }
        var wishCount = document.getElementById('wishlistCount');
        if (wishCount) wishCount.textContent = String(st.wishlist.length);
        var cartCountEl = document.getElementById('cartCount');
        if (cartCountEl) cartCountEl.textContent = String(STORE.cartCount());
    }
    function bindOrderActions(host) {
        if (!host || !STORE) return;
        $all('[data-order-dispatch]', host).forEach(function (b) {
            b.addEventListener('click', function () {
                var id = b.getAttribute('data-order-dispatch');
                STORE.updateOrderStatus(id, 'Dispatched');
                toast.push({ title: 'Order dispatched', desc: id, type: 'success' });
                renderDeskPanels();
            });
        });
        $all('[data-order-archive]', host).forEach(function (b) {
            b.addEventListener('click', function () {
                STORE.archiveOrder(b.getAttribute('data-order-archive'));
                toast.push({ title: 'Archived', type: 'info' });
                renderDeskLists(); renderDeskPanels();
            });
        });
        $all('[data-order-remove]', host).forEach(function (b) {
            b.addEventListener('click', function () {
                lastRemovedOrder = STORE.removeOrder(b.getAttribute('data-order-remove'));
                toast.push({ title: 'Removed', desc: 'Use Undo in Yard Orders to restore.', type: 'info' });
                renderDeskPanels();
            });
        });
        $all('[data-order-view]', host).forEach(function (b) {
            b.addEventListener('click', function () {
                var id = b.getAttribute('data-order-view');
                var all = STORE.getState().orders.concat(STORE.getState().quotes);
                var found = null;
                all.forEach(function (o) { if (o.id === id) found = o; });
                if (!found) return;
                var items = (found.items || []).map(function (i) {
                    return '<div class="mini-row"><div><div class="mr-name">' + esc(i.name || i.id) + '</div><div class="mr-meta">' + esc(i.id) + ' × ' + (i.qty || 1) + '</div></div><span class="tabular-nums">' + ksh((i.price || 0) * (i.qty || 1)) + '</span></div>';
                }).join('') || '<p class="d-meta">No line items.</p>';
                openDetail('Request ' + found.id,
                    '<table class="kv-table">' +
                    '<tr><th>Customer</th><td>' + esc(found.customerName || '') + '</td></tr>' +
                    '<tr><th>Phone</th><td>' + esc(found.phone || '') + '</td></tr>' +
                    '<tr><th>Type / status</th><td>' + esc(found.type || '') + ' · ' + esc(found.status || '') + '</td></tr>' +
                    '<tr><th>Total</th><td>' + ksh(found.total || 0) + '</td></tr>' +
                    (found.vin ? '<tr><th>VIN</th><td>' + esc(found.vin) + '</td></tr>' : '') +
                    (found.notes ? '<tr><th>Notes</th><td>' + esc(found.notes) + '</td></tr>' : '') +
                    '</table><h4 style="margin:14px 0 8px">Items</h4>' + items, '');
            });
        });
    }
    function bindDesk() {
        var tabs = document.getElementById('deskTabs');
        if (tabs && M) M.initPillTabs(tabs, function (v) { switchDeskPanel(v); });
        var clearBtn = document.getElementById('clearBuildHoldBtn');
        if (clearBtn && M) {
            M.initHoldButton(clearBtn, function () {
                if (!STORE) return;
                var ids = STORE.getState().buildList.map(function (i) { return i.id; });
                ids.forEach(function (id) { STORE.removeFromBuild(id); });
                toast.push({ title: 'Saved build cleared', type: 'info' });
                renderDeskLists();
            }, 1000);
        }
        renderDeskLists();
        renderDeskPanels();
        if (STORE) {
            STORE.pullShortlist().then(function () { renderDeskPanels(); paintHearts(); });
            STORE.subscribe(function () {
                /* counts + panels refresh; drag lists re-render only on explicit actions */
                var wc = document.getElementById('wishlistCount');
                var cc = document.getElementById('cartCount');
                if (wc) wc.textContent = String(STORE.getState().wishlist.length);
                if (cc) cc.textContent = String(STORE.cartCount());
                renderCart();
            });
        }
    }
    function switchDeskPanel(key) {
        $all('.desk-panel').forEach(function (p) {
            p.classList.toggle('is-active', p.getAttribute('data-panel') === key);
        });
        if (M) {
            var tabs = document.getElementById('deskTabs');
            if (tabs) M.movePillIndicator(tabs, tabs.querySelector('[data-value="' + key + '"]'));
        }
    }

    /* --------------------------- Finder stepper -------------------------- */
    var finder = {
        step: 1, vehicle: '', category: 'Brakes & Rotors', condition: 'Genuine OEM',
        budget: 35000, delivery: 'Yard Pickup'
    };
    function setFinderStep(n) {
        finder.step = Math.max(1, Math.min(5, n));
        $all('.finder-step').forEach(function (s) {
            s.classList.toggle('is-active', parseInt(s.getAttribute('data-finder-step'), 10) === finder.step);
        });
        var badge = document.getElementById('finderStepBadge');
        if (badge) badge.textContent = 'STEP ' + finder.step + ' OF 5';
        var fill = document.getElementById('finderProgressFill');
        if (fill) fill.style.transform = 'scaleX(' + (finder.step / 5) + ')';
        var back = document.getElementById('finderBackBtn');
        var next = document.getElementById('finderNextBtn');
        var submit = document.getElementById('submitInquiryBtn');
        if (back) back.style.visibility = finder.step === 1 ? 'hidden' : 'visible';
        if (next) next.style.display = finder.step === 5 ? 'none' : '';
        if (submit) submit.style.display = finder.step === 5 ? '' : 'none';
    }
    function bindFinder() {
        var form = document.getElementById('inquiryForm');
        if (!form) return;
        $all('[data-vehicle-preset]').forEach(function (btn) {
            btn.addEventListener('click', function () {
                var input = document.getElementById('finderVehicleInput');
                if (input) { input.value = btn.getAttribute('data-vehicle-preset'); input.focus(); }
            });
        });
        [['cat', 'category'], ['cond', 'condition'], ['deliv', 'delivery']].forEach(function (pair) {
            var attr = 'data-finder-' + pair[0];
            $all('[' + attr + ']').forEach(function (card) {
                card.addEventListener('click', function () {
                    var group = card.closest('[role="radiogroup"]') || card.parentNode;
                    $all('[' + attr + ']', group).forEach(function (c) {
                        var on = c === card;
                        c.classList.toggle('is-selected', on);
                        c.setAttribute('aria-checked', on ? 'true' : 'false');
                    });
                    finder[pair[1]] = card.getAttribute(attr);
                });
            });
        });
        if (M) M.bindSlider(document.getElementById('finderBudgetSlider'), function (v) { return ksh(v); }, function (v) { finder.budget = v; });
        var next = document.getElementById('finderNextBtn');
        var back = document.getElementById('finderBackBtn');
        if (next) next.addEventListener('click', function () {
            if (finder.step === 1) {
                var input = document.getElementById('finderVehicleInput');
                var val = input ? input.value.trim() : '';
                if (val.length < 3) {
                    toast.push({ title: 'Tell us the vehicle or VIN', desc: 'Enter a make/model/year or a 17-character VIN.', type: 'error' });
                    if (input) input.focus();
                    return;
                }
                finder.vehicle = val;
            }
            setFinderStep(finder.step + 1);
        });
        if (back) back.addEventListener('click', function () { setFinderStep(finder.step - 1); });
        form.addEventListener('submit', function (ev) {
            ev.preventDefault();
            var name = (document.getElementById('inqName') || {}).value || '';
            var phone = (document.getElementById('inqPhone') || {}).value || '';
            var email = (document.getElementById('inqEmail') || {}).value || '';
            var notesField = (document.getElementById('inqNotes') || {}).value || '';
            name = String(name).trim(); phone = String(phone).trim();
            if (!name || phone.length < 7) {
                toast.push({ title: 'Name and phone required', desc: 'So the parts desk can send your quote.', type: 'error' });
                var focusEl = document.getElementById('inqName');
                if (focusEl) focusEl.focus();
                return;
            }
            try { localStorage.setItem('nyumba-customer', JSON.stringify({ name: name, phone: phone })); } catch (e) {}
            var vehInput = document.getElementById('finderVehicleInput');
            var vehicleLabel = (vehInput && vehInput.value.trim()) || finder.vehicle || 'Not specified';
            var isVin = /^[A-HJ-NPR-Z0-9]{17}$/.test(vehicleLabel.toUpperCase());
            var notes = [finder.category, finder.condition, 'Budget ' + ksh(finder.budget), finder.delivery, notesField].filter(Boolean).join(' · ');
            if (!STORE) return;
            STORE.submitRequest({
                type: isVin ? 'vin-upload' : 'inquiry',
                customerName: name, phone: phone, email: String(email).trim(),
                vin: isVin ? vehicleLabel.toUpperCase() : '',
                notes: notes, total: finder.budget,
                vehicle: { label: vehicleLabel },
                customization: { category: finder.category, condition: finder.condition, budget: finder.budget, delivery: finder.delivery }
            }).then(function (res) {
                var rec = (res && res.request) || {};
                var box = document.getElementById('inquiryConfirmBox');
                if (box) box.classList.add('is-open');
                var host = document.getElementById('inquiryCheckHost');
                if (host && M) { host.innerHTML = M.createCheckmarkSvg({ size: 'md', playing: true, label: 'Request logged' }); M.animateCheckmark(host); }
                var summary = document.getElementById('finderStaffSummary');
                if (summary) {
                    summary.textContent = (rec.id || 'Logged') + ' · ' + name + ' · ' + vehicleLabel + ' · ' + finder.category + ' · ' + finder.condition +
                        ' · Budget ' + ksh(finder.budget) + ' · ' + finder.delivery + ' · ' + phone;
                }
                toast.push({ title: 'Parts request logged', desc: (rec.id || '') + (res && res.offline ? ' Saved on this device (offline demo).' : ''), type: 'success' });
                renderDeskPanels();
            }).catch(function (err) {
                toast.push({ title: 'Could not log request', desc: err.message, type: 'error' });
            });
        });
        setFinderStep(1);
    }

    /* --------------------------- Fitment + logbook ----------------------- */
    var attachmentPath = '';
    function localDecodeVin(vin) {
        var wmi = vin.slice(0, 3), p2 = vin.slice(0, 2);
        var yearMap = { F: 2015, G: 2016, H: 2017, J: 2018, K: 2019, L: 2020, M: 2021, N: 2022, P: 2023, R: 2024, S: 2025, T: 2026 };
        var year = yearMap[vin[9]] || 2020;
        var make = 'Toyota';
        if (wmi === 'JTH' || wmi === '2T2') make = 'Lexus';
        else if (p2 === 'JF') make = 'Subaru';
        else if (p2 === 'JM') make = 'Mazda';
        else if (p2 === 'JN') make = 'Nissan';
        else if (p2 === 'JH' || wmi === '1HG' || wmi === '2HG') make = 'Honda';
        else if (p2 === 'WB' || wmi === '5UX') make = 'BMW';
        else if (wmi === 'WDD' || wmi === 'W1K' || wmi === 'WDB' || wmi === '4JG') make = 'Mercedes-Benz';
        else if (p2 === 'WA') make = 'Audi';
        else if (p2 === 'WV') make = 'Volkswagen';
        else if (wmi === 'SAL') make = 'Land Rover';
        var parts = (D.parts || []).filter(function (p) { return String(p.make || '').toLowerCase() === make.toLowerCase(); }).slice(0, 6);
        return { vehicle: year + ' ' + make + ' (WMI ' + wmi + ')', make: make, year: year, parts: parts };
    }
    function renderFitmentParts(parts) {
        var grid = document.getElementById('fitmentResultsGrid');
        if (!grid) return;
        if (!parts.length) { grid.innerHTML = '<p class="d-meta">No candidate entries yet — the desk will confirm by VIN.</p>'; return; }
        grid.innerHTML = parts.map(function (p) {
            var full = findPart(p.id) || p;
            return '<div class="fitment-chip"><div class="fc-name">' + esc(full.name) + '</div>' +
                '<div class="fc-meta">' + esc(full.oemCode || full.oem || p.id) + ' · ' + esc(full.make || '') + (full.price ? ' · ' + ksh(full.price) : '') + '</div>' +
                (full.id && STORE ? '<button type="button" class="btn btn-ghost btn-sm" style="margin-top:8px" data-action="add-cart" data-kind="part" data-id="' + esc(full.id) + '">Add to Quote</button>' : '') +
                '</div>';
        }).join('');
    }
    function setFitmentStatus(title, code, ok) {
        var t = document.getElementById('fitmentStatusTitle');
        var c = document.getElementById('fitmentDecodedCode');
        var icon = document.getElementById('fitmentStatusIcon');
        if (t) t.textContent = title;
        if (c) c.textContent = code;
        if (icon && M) icon.innerHTML = ok ? M.createCheckmarkSvg({ size: 'sm', playing: true }) : '<i class="fas fa-file-signature" style="font-size:1.2rem;color:var(--graphite-muted)"></i>';
    }
    function bindFitment() {
        var btn = document.getElementById('checkFitmentBtn');
        if (!btn) return;
        btn.addEventListener('click', function () {
            var vinEl = document.getElementById('vinInput');
            var nameEl = document.getElementById('vinRequestName');
            var phoneEl = document.getElementById('vinRequestPhone');
            var vin = vinEl ? vinEl.value.trim().toUpperCase() : '';
            var name = nameEl ? nameEl.value.trim() : '';
            var phone = phoneEl ? phoneEl.value.trim() : '';
            if (!/^[A-HJ-NPR-Z0-9]{17}$/.test(vin)) {
                setFitmentStatus('Enter a valid 17-character VIN', 'Letters I, O and Q are not used in VINs. Check the plate or logbook.', false);
                toast.push({ title: 'Invalid VIN', desc: 'A VIN is 17 characters (no I, O, Q).', type: 'error' });
                if (vinEl) vinEl.focus();
                return;
            }
            if (!name || phone.length < 7) {
                toast.push({ title: 'Name and phone required', desc: 'So the desk can send your fitment result.', type: 'error' });
                if (nameEl) nameEl.focus();
                return;
            }
            setFitmentStatus('Checking catalogue…', vin, false);
            var finish = function (result, offline) {
                setFitmentStatus(result.vehicle || 'Catalogue match queued', result.matchSummary || (result.vehicle + ' · supplier confirmation required'), true);
                renderFitmentParts(result.parts || []);
                if (STORE) {
                    STORE.submitRequest({
                        type: 'vin-upload', customerName: name, phone: phone, vin: vin,
                        attachmentPath: attachmentPath,
                        notes: (offline ? 'VIN fitment request (offline catalog reference). ' : 'VIN fitment request. ') + (result.vehicle || ''),
                        vehicle: { label: result.vehicle || vin },
                        items: (result.parts || []).map(function (p) { return { id: p.id, name: p.name }; })
                    }).then(function (res) {
                        var rec = (res && res.request) || {};
                        toast.push({ title: 'Fitment request logged', desc: (rec.id || '') + ' — the desk will confirm exact OEM fitment.', type: 'success' });
                        renderDeskPanels();
                    });
                }
            };
            if (FIT && FIT.checkVin) {
                FIT.checkVin(vin).then(function (result) { finish(result, false); }).catch(function () {
                    finish(localDecodeVin(vin), true);
                });
            } else {
                finish(localDecodeVin(vin), true);
            }
        });
        var uploadBtn = document.getElementById('uploadLogbookBtn');
        var fileInput = document.getElementById('logbookFileInput');
        var status = document.getElementById('logbookStatus');
        if (uploadBtn && fileInput) uploadBtn.addEventListener('click', function () { fileInput.click(); });
        if (fileInput) fileInput.addEventListener('change', function () {
            var file = fileInput.files && fileInput.files[0];
            if (!file || !STORE) return;
            if (status) status.textContent = 'Uploading ' + file.name + '…';
            STORE.uploadLogbook(file).then(function (res) {
                attachmentPath = res.path || '';
                if (status) status.textContent = 'Selected: ' + file.name + ' — it will be sent privately with your fitment request.';
                toast.push({ title: 'Logbook file attached', desc: file.name, type: 'success' });
            }).catch(function (err) {
                if (status) status.textContent = err.message;
                toast.push({ title: 'Upload failed', desc: err.message, type: 'error' });
            });
        });
    }

    /* --------------------------- Header search --------------------------- */
    function bindHeaderSearch() {
        var input = document.getElementById('headerSearchInput');
        var results = document.getElementById('headerSearchResults');
        var wrap = document.getElementById('headerSearch');
        if (!input || !results) return;
        function hide() { results.classList.remove('is-open'); results.innerHTML = ''; }
        function run() {
            var q = input.value.trim().toLowerCase();
            if (q.length < 2) { hide(); return; }
            var hits = [];
            (D.parts || []).forEach(function (p) {
                if (hits.length < 5 && ((p.name + ' ' + (p.oemCode || '') + ' ' + p.id).toLowerCase().indexOf(q) !== -1)) {
                    hits.push({ kind: 'part', id: p.id, title: p.name, meta: (p.oemCode || p.id) + ' · ' + ksh(p.price) });
                }
            });
            (FLEET.vehicles || []).forEach(function (v) {
                if (hits.length < 9 && ((v.make + ' ' + v.model + ' ' + v.yearLabel).toLowerCase().indexOf(q) !== -1)) {
                    hits.push({ kind: 'vehicle', id: v.slug, title: v.make + ' ' + v.model + ' ' + v.yearLabel, meta: v.region });
                }
            });
            (D.additionals || []).forEach(function (a) {
                if (hits.length < 10 && ((a.name + ' ' + (a.vehicleName || '')).toLowerCase().indexOf(q) !== -1)) {
                    hits.push({ kind: 'additional', id: a.id, title: a.name, meta: (a.vehicleName || '') + ' · ' + ksh(a.price) });
                }
            });
            if (!hits.length) {
                results.innerHTML = '<div class="search-result"><span>No matches — try a part number or model.</span></div>';
            } else {
                results.innerHTML = hits.map(function (h) {
                    return '<div class="search-result" role="option" tabindex="0" data-search-kind="' + esc(h.kind) + '" data-search-id="' + esc(h.id) + '"><span>' + esc(h.title) + '</span><small>' + esc(h.meta) + '</small></div>';
                }).join('');
            }
            results.classList.add('is-open');
            results.style.display = '';
        }
        input.addEventListener('input', debounce(run, 130));
        results.addEventListener('click', function (ev) {
            var row = ev.target.closest ? ev.target.closest('[data-search-kind]') : null;
            if (!row) return;
            var kind = row.getAttribute('data-search-kind'), id = row.getAttribute('data-search-id');
            hide();
            if (wrap) wrap.classList.remove('is-open');
            if (kind === 'vehicle') openVehicleDetail(id);
            else { var p = findPart(id); if (p) openPartDetail(p, kind === 'additional'); }
        });
        document.addEventListener('click', function (ev) {
            if (wrap && !wrap.contains(ev.target)) hide();
        });
        input.addEventListener('keydown', function (ev) {
            if (ev.key === 'Escape') hide();
            if (ev.key === 'Enter') {
                var first = results.querySelector('[data-search-kind]');
                if (first) first.click();
            }
        });
    }

    /* --------------------------- Nav misc -------------------------------- */
    function bindNavMisc() {
        var burger = document.getElementById('hamburgerBtn');
        var menu = document.getElementById('navMenu');
        if (burger && menu) burger.addEventListener('click', function () {
            var open = menu.classList.toggle('is-open');
            burger.setAttribute('aria-expanded', open ? 'true' : 'false');
        });
        var cartBtn = document.getElementById('cartNavBtn');
        if (cartBtn) cartBtn.addEventListener('click', function () { renderCart(); openDrawer(cartDrawer); });
        var wishBtn = document.getElementById('wishlistNavBtn');
        if (wishBtn) wishBtn.addEventListener('click', openWishlist);
        var heroQuote = document.getElementById('heroQuoteBtn');
        if (heroQuote) heroQuote.addEventListener('click', function () {
            var contact = document.getElementById('contact');
            if (contact) contact.scrollIntoView({ behavior: 'smooth', block: 'start' });
            setTimeout(function () { var i = document.getElementById('finderVehicleInput'); if (i) i.focus(); }, 500);
        });
        var submitOrder = document.getElementById('submitOrderBtn');
        if (submitOrder) submitOrder.addEventListener('click', function () { submitCartRequest('parts-order'); });
        var reqQuote = document.getElementById('requestQuoteDrawerBtn');
        if (reqQuote) reqQuote.addEventListener('click', function () { submitCartRequest('quote'); });
        /* scroll-spy */
        var sections = [['home', '#home'], ['inventory', '#inventory'], ['parts', '#parts'], ['fitment', '#fitment'], ['contact', '#contact']];
        if ('IntersectionObserver' in window) {
            var spy = new IntersectionObserver(function (entries) {
                entries.forEach(function (entry) {
                    if (!entry.isIntersecting) return;
                    $all('.nav-item').forEach(function (li) { li.classList.remove('is-active'); });
                    var link = $('a[href="#' + entry.target.id + '"]');
                    if (link && link.closest) { var li = link.closest('.nav-item'); if (li) li.classList.add('is-active'); }
                });
            }, { rootMargin: '-40% 0px -55% 0px' });
            sections.forEach(function (s) { var el = document.getElementById(s[0]); if (el) spy.observe(el); });
        }
    }

    /* --------------------------- Init ------------------------------------ */
    function init() {
        renderArrivals();
        bindInventoryFilters();
        renderParts();
        renderFeaturedParts();
        bindPartFilters();
        renderInventory();
        bindCalculator();
        bindDesk();
        bindFinder();
        bindFitment();
        bindHeaderSearch();
        bindNavMisc();
        renderCart();
        paintHearts();
        var loader = document.getElementById('loadingScreen');
        setTimeout(function () {
            if (loader) {
                loader.classList.add('is-hidden');
                setTimeout(function () { if (loader.parentNode) loader.parentNode.removeChild(loader); }, 500);
            }
        }, 350);
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
    else init();

    window.NyumbaApp = {
        renderInventory: renderInventory,
        renderParts: renderParts,
        renderCart: renderCart,
        openVehicleDetail: openVehicleDetail,
        openPartDetail: openPartDetail,
        openWishlist: openWishlist,
        setCalcVehicle: setCalcVehicle
    };
})();
