/* ============================================================================
   Nyumba Motors — Application Wiring (Car Yard, Parts Desk, VIN Fitment)
   Classic script (file:// safe). Wires all 20 NyumbaMotion primitives.
   ============================================================================ */
(function () {
    'use strict';

    const M = window.NyumbaMotion;
    const D = window.NyumbaData;
    const HIGH_VALUE_THRESHOLD = 50000;

    function formatPrice(val) {
        return 'Ksh ' + Math.round(Number(val) || 0).toLocaleString('en-KE');
    }

    function escapeHtml(str) {
        return String(str).replace(/[&<>"']/g, (ch) => ({
            '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
        }[ch]));
    }

    function carPlaceholderSvg(car) {
        return `<div class="car-image-placeholder" style="display:none;flex-direction:column;gap:6px;padding:16px;text-align:center;">
            <i class="fas fa-car-side" style="font-size:2.4rem;color:var(--accent-primary);"></i>
            <span style="font-family:'Space Grotesk',sans-serif;font-size:0.88rem;color:var(--text-primary);">${escapeHtml(car.year + ' ' + car.make + ' ' + car.model)}</span>
            <span style="font-size:0.72rem;color:var(--text-muted);">${escapeHtml(car.stockCode)}</span>
        </div>`;
    }

    /* ------------------------------------------------------------------------
       Application State
       ------------------------------------------------------------------------ */
    const state = {
        cars: D.cars.slice(),
        parts: D.parts.map((p) => Object.assign({}, p)),
        wishlist: new Set(['P-101', 'CAR-3']),
        cart: [
            { id: 'P-102', qty: 2 },
            { id: 'P-104', qty: 1 }
        ],
        buildList: D.initialBuildList.map((b) => Object.assign({}, b)),
        pickQueue: D.initialPickQueue.map((q) => Object.assign({}, q)),
        priorityJobs: D.initialPriorityJobs.map((j) => Object.assign({}, j)),
        orders: D.initialOrders.map((o) => Object.assign({}, o)),
        quoteRequests: D.initialQuoteRequests.map((q) => Object.assign({}, q)),
        archivedInquiries: D.initialArchivedInquiries.map((a) => Object.assign({}, a)),
        partCategory: 'all',
        partCondition: 'all',
        calcVehicle: D.cars[2] // Default 2020 Toyota Harrier
    };

    const toast = M.createToastStack();
    let deskTabsApi = null;
    let progressButtons = {};
    let carPriceSlider = null;
    let carMileageSlider = null;
    let partPriceSlider = null;
    let depositSlider = null;
    let termSlider = null;

    /* ------------------------------------------------------------------------
       Counters & Live Stock Odometer Sync
       ------------------------------------------------------------------------ */
    function updateHeaderCounts() {
        const cartQty = state.cart.reduce((sum, item) => sum + item.qty, 0);
        M.renderOdometer(document.getElementById('cartCount'), String(cartQty));
        M.renderOdometer(document.getElementById('wishlistCount'), String(state.wishlist.size));
        const liveUnits = state.parts.reduce((s, p) => s + p.stockCount, 0);
        const statStock = document.getElementById('statPartsInStock');
        if (statStock) M.renderOdometer(statStock, String(liveUnits));
    }

    function updateCartTotalOdo() {
        const total = state.cart.reduce((sum, entry) => {
            const p = state.parts.find((x) => x.id === entry.id);
            return sum + (p ? p.price * entry.qty : 0);
        }, 0);
        const el = document.getElementById('cartTotalOdo');
        if (el) M.renderOdometer(el, formatPrice(total));
    }

    function updateBuildTotalOdo() {
        const total = state.buildList.reduce((sum, b) => sum + b.price, 0);
        const el = document.getElementById('buildTotalOdo');
        if (el) M.renderOdometer(el, formatPrice(total));
    }

    /* ------------------------------------------------------------------------
       Shared Utility Actions (Compare, Share, Invoice)
       ------------------------------------------------------------------------ */
    function shareSpecSheet(title, code) {
        toast.push({
            title: 'Spec sheet link ready',
            desc: `${title} (${code}) copied for sharing.`,
            type: 'info'
        });
        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(`${title} — OEM/Stock: ${code} — Nyumba Motors Westlands`).catch(() => {});
        }
    }

    function downloadInvoice(title, refCode, amount) {
        toast.push({
            title: 'Invoice downloaded',
            desc: `Pro-forma ${refCode} (${formatPrice(amount)}) saved.`,
            type: 'success'
        });
    }

    function compareItem(title, meta) {
        toast.push({
            title: 'Added to compare sheet',
            desc: `${title} · ${meta}`,
            type: 'info'
        });
    }

    /* ------------------------------------------------------------------------
       #19 Carousel Depth: Recently Arrived Vehicles & Featured Parts
       ------------------------------------------------------------------------ */
    function renderArrivalsCarousel() {
        const track = document.getElementById('arrivalsTrack');
        if (!track) return;
        track.innerHTML = state.cars.map((car) => `
            <div class="m-carousel-slide">
                <article class="showcase-card">
                    <div class="showcase-card-img">
                        <img src="${car.image}" alt="${escapeHtml(car.year + ' ' + car.make + ' ' + car.model)}" onerror="this.style.display='none';this.nextElementSibling.style.display='flex';">
                        ${carPlaceholderSvg(car)}
                        <span class="car-badge ${car.inStock ? '' : 'car-badge--transit'}" style="position:absolute;top:12px;left:12px;">${car.inStock ? escapeHtml(car.grade) : 'IN TRANSIT'}</span>
                    </div>
                    <div class="showcase-card-body">
                        <div class="showcase-card-title">${escapeHtml(car.year + ' ' + car.make + ' ' + car.model)}</div>
                        <div class="showcase-card-meta">
                            <span class="tabular-nums">${escapeHtml(car.mileage)} · ${escapeHtml(car.transmission)}</span>
                            <span class="showcase-price tabular-nums">${formatPrice(car.price)}</span>
                        </div>
                        <button type="button" class="btn btn-ghost btn-sm" data-open-car="${car.id}" style="margin-top:auto;">
                            <i class="fas fa-images"></i><span>Inspect Gallery &amp; Specs</span>
                        </button>
                    </div>
                </article>
            </div>`).join('');

        M.initCarouselDepth(document.getElementById('arrivalsCarousel'), { slideWidth: 340 });
        track.querySelectorAll('[data-open-car]').forEach((btn) => {
            btn.addEventListener('click', () => openDetailDrawer('car', Number(btn.dataset.openCar)));
        });
    }

    function renderFeaturedPartsCarousel() {
        const track = document.getElementById('featuredPartsTrack');
        if (!track) return;
        const featured = state.parts.filter((p) => p.featured);
        track.innerHTML = featured.map((part) => `
            <div class="m-carousel-slide">
                <article class="showcase-card">
                    <div class="part-visual">
                        ${D.partSchematicSvg(part.schema, '#6366f1')}
                    </div>
                    <div class="showcase-card-body">
                        <div class="part-oem-row">
                            <span class="part-oem">${escapeHtml(part.oem)}</span>
                            <span class="tag-chip">${escapeHtml(part.oemType)}</span>
                        </div>
                        <div class="showcase-card-title">${escapeHtml(part.name)}</div>
                        <div class="showcase-card-meta">
                            <span>${escapeHtml(part.category)}</span>
                            <span class="showcase-price tabular-nums">${formatPrice(part.price)}</span>
                        </div>
                        <button type="button" class="btn btn-primary btn-sm" data-quick-add-part="${part.id}" style="margin-top:auto;">
                            <i class="fas fa-plus"></i><span>Add to Quote</span>
                        </button>
                    </div>
                </article>
            </div>`).join('');

        M.initCarouselDepth(document.getElementById('featuredPartsCarousel'), { slideWidth: 320 });
        track.querySelectorAll('[data-quick-add-part]').forEach((btn) => {
            btn.addEventListener('click', () => addToCart(btn.dataset.quickAddPart));
        });
    }

    /* ------------------------------------------------------------------------
       Vehicle Inventory Grid + Filters (#1, #5, #7, #9, #10, #12, #15)
       ------------------------------------------------------------------------ */
    function populateCarInterestOptions() {
        const select = document.getElementById('carInterest');
        if (!select) return;
        const existingValues = new Set(Array.from(select.options).map((o) => o.value));
        state.cars.forEach((car) => {
            const label = `${car.year} ${car.make} ${car.model}`;
            if (!existingValues.has(label)) {
                const opt = document.createElement('option');
                opt.value = label;
                opt.textContent = `${label} (${formatPrice(car.price)})`;
                select.appendChild(opt);
            }
        });
    }

    function displayCars(filteredCars, withSkeleton = true) {
        const carsGrid = document.getElementById('carsGrid');
        if (!carsGrid) return;
        carsGrid.innerHTML = '';

        if (!filteredCars.length) {
            carsGrid.innerHTML = `<div class="desk-empty" style="grid-column:1/-1;">No vehicles match your current filters. Adjust budget, mileage, or toggles above.</div>`;
            return;
        }

        filteredCars.forEach((car) => {
            const wishKey = `CAR-${car.id}`;
            const liked = state.wishlist.has(wishKey);
            const card = document.createElement('article');
            card.className = 'car-card';
            card.dataset.carId = String(car.id);
            card.innerHTML = `
                <div class="car-image">
                    <img src="${car.image}" alt="${escapeHtml(car.year + ' ' + car.make + ' ' + car.model)}" onerror="this.style.display='none';this.nextElementSibling.style.display='flex';">
                    ${carPlaceholderSvg(car)}
                    <div class="car-card-topbar">
                        <span class="car-badge ${car.inStock ? '' : 'car-badge--transit'}">${car.inStock ? escapeHtml(car.condition.toUpperCase() + ' · ' + car.grade) : 'IN TRANSIT'}</span>
                        <div class="car-top-actions">
                            ${M.renderLiquidHeart(liked, `Save ${car.year} ${car.make} ${car.model}`)}
                            <button type="button" class="card-menu-btn" data-car-menu="${car.id}" aria-label="More actions" aria-haspopup="menu" aria-expanded="false">
                                <i class="fas fa-ellipsis-h"></i>
                            </button>
                        </div>
                    </div>
                </div>
                <div class="car-details">
                    <div class="car-header">
                        <div>
                            <h3 class="car-title">${escapeHtml(car.year + ' ' + car.make + ' ' + car.model)}</h3>
                            <div class="car-subcode">${escapeHtml(car.stockCode)} · ${escapeHtml(car.origin)}</div>
                        </div>
                        <div class="car-price" data-odo-price="${car.price}"></div>
                    </div>
                    <div class="car-specs">
                        <div class="car-spec"><i class="fas fa-tachometer-alt"></i><span>${escapeHtml(car.mileage)}</span></div>
                        <div class="car-spec"><i class="fas fa-cog"></i><span>${escapeHtml(car.transmission)}</span></div>
                        <div class="car-spec"><i class="fas fa-gas-pump"></i><span>${escapeHtml(car.fuel)}</span></div>
                        <div class="car-spec"><i class="fas fa-shield-halved"></i><span>${car.warranty ? '12mo Warranty' : 'As-Inspected'}</span></div>
                    </div>
                    <p class="car-description">${escapeHtml(car.description)}</p>
                    <div class="car-footer-meta">
                        ${M.renderAvatarFanOut(car.team, { small: true, label: 'Assigned specialists' })}
                        <span class="tag-chip">${car.inStock ? 'Ready in Yard' : 'ETA 10 Days'}</span>
                    </div>
                    <div class="car-card-actions">
                        <button type="button" class="btn-inquire" data-open-car="${car.id}"><i class="fas fa-eye"></i><span>View Specs</span></button>
                        <button type="button" class="btn btn-primary btn-sm" data-inquire-car="${escapeHtml(car.year + ' ' + car.make + ' ' + car.model)}">
                            <i class="fas fa-calculator"></i><span>Estimate / Reserve</span>
                        </button>
                    </div>
                </div>`;

            carsGrid.appendChild(card);

            M.renderOdometer(card.querySelector('[data-odo-price]'), formatPrice(car.price));

            // Liquid heart (#10)
            const heartBtn = card.querySelector('[data-heart-btn]');
            heartBtn?.addEventListener('click', () => toggleWishlist(wishKey, `${car.year} ${car.make} ${car.model}`, heartBtn));

            // Origin-aware ••• menu (#7)
            const menuBtn = card.querySelector('[data-car-menu]');
            menuBtn?.addEventListener('click', () => {
                M.openOriginMenu(menuBtn, [
                    { label: 'Compare Specs', icon: 'fas fa-code-compare', onClick: () => compareItem(`${car.year} ${car.make} ${car.model}`, `${car.mileage} · ${car.engine}`) },
                    { label: 'Share Spec Sheet', icon: 'fas fa-share-nodes', onClick: () => shareSpecSheet(`${car.year} ${car.make} ${car.model}`, car.stockCode) },
                    { label: 'Download Invoice', icon: 'fas fa-file-arrow-down', onClick: () => downloadInvoice(`${car.year} ${car.make} ${car.model}`, car.stockCode, car.price) },
                    { label: 'Load in Calculator', icon: 'fas fa-calculator', onClick: () => selectCarForCalculator(car) },
                    { separator: true },
                    { label: 'Hide from View', icon: 'fas fa-trash-alt', danger: true, onClick: () => removeCarCardPreview(card, car) }
                ]);
            });

            card.querySelector('[data-open-car]')?.addEventListener('click', () => openDetailDrawer('car', car.id));
            card.querySelector('[data-inquire-car]')?.addEventListener('click', () => {
                selectCarForCalculator(car);
                inquireAboutCar(`${car.year} ${car.make} ${car.model}`);
            });

            if (withSkeleton) {
                M.applySkeletonHandoff(card, 'card', 160 + (filteredCars.indexOf(car) % 3) * 70);
            }
        });
    }

    function removeCarCardPreview(cardEl, car) {
        M.collapseAndRemove(cardEl, {
            focusFallback: document.getElementById('makeFilter'),
            onDone: () => {
                toast.push({
                    title: 'Listing hidden',
                    desc: `${car.year} ${car.make} ${car.model} removed from view.`,
                    type: 'warning',
                    onUndo: () => {
                        filterCars(false);
                        toast.push({ title: 'Listing restored', desc: `${car.make} ${car.model} is back.`, type: 'success' });
                    }
                });
            }
        });
    }

    function filterCars(withSkeleton = true) {
        const makeVal = document.getElementById('makeFilter').value;
        const priceBracket = document.getElementById('priceFilter').value;
        const yearVal = document.getElementById('yearFilter').value;
        const sortVal = document.getElementById('carSortFilter').value;
        const inStockOnly = document.getElementById('carInStockToggle').checked;
        const warrantyOnly = document.getElementById('carWarrantyToggle').checked;
        const refubOnly = document.getElementById('carConditionToggle').checked;
        const maxPrice = Number(document.getElementById('carMaxPriceSlider').value || 1600000);
        const maxMileage = Number(document.getElementById('carMaxMileageSlider').value || 100000);

        let filtered = state.cars.filter((car) => {
            if (makeVal !== 'all' && car.make !== makeVal) return false;
            if (priceBracket === '0-600000' && car.price >= 600000) return false;
            if (priceBracket === '600000-900000' && (car.price < 600000 || car.price > 900000)) return false;
            if (priceBracket === '900000-1300000' && (car.price < 900000 || car.price > 1300000)) return false;
            if (priceBracket === '1300000+' && car.price <= 1300000) return false;
            if (yearVal === '2021-2024' && (car.year < 2021 || car.year > 2024)) return false;
            if (yearVal === '2018-2020' && (car.year < 2018 || car.year > 2020)) return false;
            if (yearVal === '2015-2017' && (car.year < 2015 || car.year > 2017)) return false;
            if (yearVal === '2012-2014' && (car.year < 2012 || car.year > 2014)) return false;
            if (inStockOnly && !car.inStock) return false;
            if (warrantyOnly && !car.warranty) return false;
            if (refubOnly && car.condition !== 'Refurbished') return false;
            if (car.price > maxPrice) return false;
            if (car.mileageNum > maxMileage) return false;
            return true;
        });

        if (sortVal === 'price-asc') filtered.sort((a, b) => a.price - b.price);
        else if (sortVal === 'price-desc') filtered.sort((a, b) => b.price - a.price);
        else if (sortVal === 'mileage-asc') filtered.sort((a, b) => a.mileageNum - b.mileageNum);

        displayCars(filtered, withSkeleton);
    }

    function inquireAboutCar(carName) {
        const select = document.getElementById('carInterest');
        if (select) {
            const found = Array.from(select.options).find((o) => o.value === carName);
            select.value = found ? carName : 'general';
        }
        document.getElementById('contact')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        setTimeout(() => document.getElementById('inqName')?.focus(), 550);
    }
    window.inquireAboutCar = inquireAboutCar;

    /* ------------------------------------------------------------------------
       Parts Catalog Grid + Filters (#1, #3, #4, #5, #7, #9, #10, #12, #15)
       ------------------------------------------------------------------------ */
    function filterParts(withSkeleton = true) {
        const inStockOnly = document.getElementById('partInStockToggle').checked;
        const oemOnly = document.getElementById('partOemToggle').checked;
        const newOnly = document.getElementById('partNewOnlyToggle').checked;
        const warrantyOnly = document.getElementById('partWarrantyToggle').checked;
        const vehicleVal = document.getElementById('partVehicleFilter').value;
        const sortVal = document.getElementById('partSortFilter').value;
        const maxPrice = Number(document.getElementById('partMaxPriceSlider').value || 70000);

        let list = state.parts.filter((p) => {
            if (state.partCategory !== 'all' && p.category !== state.partCategory) return false;
            if (state.partCondition !== 'all' && p.condition !== state.partCondition) return false;
            if (inStockOnly && !p.inStock) return false;
            if (oemOnly && p.oemType !== 'OEM') return false;
            if (newOnly && p.condition !== 'New') return false;
            if (warrantyOnly && !p.warranty) return false;
            if (vehicleVal !== 'all' && !p.fits.includes(vehicleVal)) return false;
            if (p.price > maxPrice) return false;
            return true;
        });

        if (sortVal === 'price-asc') list.sort((a, b) => a.price - b.price);
        else if (sortVal === 'price-desc') list.sort((a, b) => b.price - a.price);
        else if (sortVal === 'stock-desc') list.sort((a, b) => b.stockCount - a.stockCount);

        renderPartsGrid(list, withSkeleton);
    }

    function renderPartsGrid(list, withSkeleton = true) {
        const grid = document.getElementById('partsGrid');
        if (!grid) return;
        grid.innerHTML = '';

        if (!list.length) {
            grid.innerHTML = `<div class="desk-empty" style="grid-column:1/-1;">No parts match these filters. Clear a toggle or adjust the price ceiling.</div>`;
            return;
        }

        list.forEach((part, idx) => {
            const liked = state.wishlist.has(part.id);
            const stockClass = part.stockCount === 0 ? 'stock-pill--out' : part.stockCount <= 4 ? 'stock-pill--low' : '';
            const stockLabel = part.stockCount === 0 ? 'Out of Stock' : `${part.stockCount} in stock`;

            const card = document.createElement('article');
            card.className = 'part-card';
            card.innerHTML = `
                <div class="part-visual">
                    ${D.partSchematicSvg(part.schema, '#6366f1')}
                    <div class="car-card-topbar">
                        <span class="car-badge">${escapeHtml(part.oemType)} · ${escapeHtml(part.condition)}</span>
                        <div class="car-top-actions">
                            ${M.renderLiquidHeart(liked, `Shortlist ${part.name}`)}
                            <button type="button" class="card-menu-btn" data-part-menu="${part.id}" aria-label="Part actions" aria-haspopup="menu" aria-expanded="false">
                                <i class="fas fa-ellipsis-h"></i>
                            </button>
                        </div>
                    </div>
                </div>
                <div class="part-body">
                    <div class="part-oem-row">
                        <span class="part-oem">${escapeHtml(part.oem)}</span>
                        <span class="stock-pill ${stockClass}" data-stock-odo="${part.id}">${escapeHtml(stockLabel)}</span>
                    </div>
                    <h3 class="part-title">${escapeHtml(part.name)}</h3>
                    <div class="part-fit-tags">
                        ${part.fits.map((f) => `<span class="tag-chip">${escapeHtml(f)}</span>`).join('')}
                        ${part.warranty ? '<span class="tag-chip">Warranty</span>' : ''}
                    </div>
                    <div class="part-suppliers-row">
                        <span>Verified Suppliers</span>
                        ${M.renderAvatarFanOut(part.suppliers, { small: true, label: 'Supplier brands' })}
                    </div>
                    <div class="part-footer">
                        <div class="part-price" data-part-price></div>
                        <button type="button" class="btn btn-primary btn-sm" data-order-part="${part.id}" data-motion="magnetic" data-mag-strength="0.2" data-mag-inner="0.14" ${part.stockCount === 0 ? 'disabled' : ''}>
                            <span class="m-magnetic-inner">
                                <i class="fas fa-cart-plus"></i>
                                <span>${part.stockCount === 0 ? 'Restocking' : 'Order Part'}</span>
                            </span>
                        </button>
                    </div>
                </div>`;

            grid.appendChild(card);

            M.renderOdometer(card.querySelector('[data-part-price]'), formatPrice(part.price));

            card.querySelector('[data-heart-btn]')?.addEventListener('click', (e) => {
                toggleWishlist(part.id, part.name, e.currentTarget);
            });

            card.querySelector('[data-part-menu]')?.addEventListener('click', (e) => {
                const trig = e.currentTarget;
                M.openOriginMenu(trig, [
                    { label: 'Inspect Part Details', icon: 'fas fa-circle-info', onClick: () => openDetailDrawer('part', part.id) },
                    { label: 'Compare Part', icon: 'fas fa-code-compare', onClick: () => compareItem(part.name, `${part.oem} · ${formatPrice(part.price)}`) },
                    { label: 'Share Spec Sheet', icon: 'fas fa-share-nodes', onClick: () => shareSpecSheet(part.name, part.oem) },
                    { label: 'Download Invoice', icon: 'fas fa-file-arrow-down', onClick: () => downloadInvoice(part.name, part.oem, part.price) },
                    { separator: true },
                    { label: 'Add to Saved Build', icon: 'fas fa-wrench', onClick: () => addPartToBuild(part) }
                ]);
            });

            card.querySelector('[data-order-part]')?.addEventListener('click', () => addToCart(part.id));

            if (withSkeleton) {
                M.applySkeletonHandoff(card, 'part-card', 150 + (idx % 3) * 65);
            }
        });

        M.initMagneticButtons(grid);
    }

    function addPartToBuild(part) {
        state.buildList.push({
            id: `B-${Date.now()}`,
            title: part.name,
            oem: part.oem,
            stage: 'Queued · Awaiting Bay',
            price: part.price,
            highValue: part.highValue || part.price >= HIGH_VALUE_THRESHOLD
        });
        renderBuildList();
        toast.push({ title: 'Added to Saved Build', desc: `${part.name} queued for installation.`, type: 'success' });
    }

    /* ------------------------------------------------------------------------
       Wishlist / Liquid Heart (#10)
       ------------------------------------------------------------------------ */
    function toggleWishlist(key, label, btnEl) {
        const adding = !state.wishlist.has(key);
        if (adding) state.wishlist.add(key);
        else state.wishlist.delete(key);

        M.setHeartState(btnEl, adding, true);
        updateHeaderCounts();
        renderWishlistRows();

        toast.push({
            title: adding ? 'Saved to shortlist' : 'Removed from shortlist',
            desc: label,
            type: adding ? 'success' : 'info'
        });
    }

    /* ------------------------------------------------------------------------
       Quote / Cart Drawer (#2, #6, #12, #18, #20)
       ------------------------------------------------------------------------ */
    function addToCart(partId) {
        const part = state.parts.find((p) => p.id === partId);
        if (!part || part.stockCount <= 0) return;

        const existing = state.cart.find((c) => c.id === partId);
        if (existing) {
            if (existing.qty >= part.stockCount) {
                toast.push({ title: 'Stock limit reached', desc: `Only ${part.stockCount} units of ${part.oem} available.`, type: 'warning' });
                return;
            }
            existing.qty += 1;
        } else {
            state.cart.push({ id: partId, qty: 1 });
        }

        updateHeaderCounts();
        toast.push({
            title: 'Added to quote',
            desc: `${part.name} (${part.oem})`,
            type: part.stockCount <= 4 ? 'warning' : 'success'
        });

        if (part.stockCount <= 4) {
            toast.push({
                title: 'Low stock warning',
                desc: `Only ${part.stockCount} left in Westlands Bay.`,
                type: 'warning'
            });
        }
        renderCartDrawer();
    }

    function openDrawer(drawerId) {
        document.getElementById('drawerBackdrop')?.classList.add('is-open');
        document.querySelectorAll('.drawer').forEach((d) => d.classList.remove('is-open'));
        document.getElementById(drawerId)?.classList.add('is-open');
    }

    function closeAllDrawers() {
        document.getElementById('drawerBackdrop')?.classList.remove('is-open');
        document.querySelectorAll('.drawer').forEach((d) => d.classList.remove('is-open'));
    }

    function renderCartDrawer() {
        const body = document.getElementById('cartDrawerBody');
        const foot = document.getElementById('cartDrawerFoot');
        if (!body) return;
        foot.style.display = 'flex';
        body.innerHTML = '';

        if (!state.cart.length) {
            body.innerHTML = `<div class="desk-empty">Your parts quote is empty. Add OEM parts or service kits from the catalog.</div>`;
            updateCartTotalOdo();
            return;
        }

        state.cart.forEach((entry) => {
            const part = state.parts.find((p) => p.id === entry.id);
            if (!part) return;
            const isHighValue = part.highValue || part.price * entry.qty >= HIGH_VALUE_THRESHOLD;

            const row = document.createElement('div');
            row.className = 'cart-item';
            row.dataset.cartId = part.id;
            row.innerHTML = `
                <div class="cart-item-info">
                    <div class="cart-item-title">${escapeHtml(part.name)}</div>
                    <div class="cart-item-sub">${escapeHtml(part.oem)} · <span data-line-odo></span></div>
                </div>
                <div class="qty-stepper" role="group" aria-label="Quantity for ${escapeHtml(part.name)}">
                    <button type="button" data-dec aria-label="Decrease quantity">−</button>
                    <span>${entry.qty}</span>
                    <button type="button" data-inc aria-label="Increase quantity">+</button>
                </div>
                ${isHighValue
                    ? `<button type="button" class="m-hold-btn m-hold-btn--compact" data-hold-remove>
                            <span class="m-hold-fill"></span>
                            <span class="m-hold-content"><i class="fas fa-trash-alt"></i><span class="m-hold-text">Hold</span></span>
                       </button>`
                    : `<button type="button" class="icon-btn" data-remove-direct aria-label="Remove ${escapeHtml(part.name)}"><i class="fas fa-trash-alt m-collapse-trash-icon"></i></button>`
                }`;

            body.appendChild(row);
            M.renderOdometer(row.querySelector('[data-line-odo]'), formatPrice(part.price * entry.qty));

            row.querySelector('[data-dec]')?.addEventListener('click', () => {
                if (entry.qty > 1) {
                    entry.qty -= 1;
                    row.querySelector('.qty-stepper span').textContent = String(entry.qty);
                    M.renderOdometer(row.querySelector('[data-line-odo]'), formatPrice(part.price * entry.qty));
                    updateHeaderCounts();
                    updateCartTotalOdo();
                } else if (isHighValue) {
                    toast.push({ title: 'High-value item', desc: 'Press and hold "Hold" button to remove safely.', type: 'warning' });
                } else {
                    removeCartItemReversible(row, entry, part);
                }
            });

            row.querySelector('[data-inc]')?.addEventListener('click', () => {
                if (entry.qty < part.stockCount) {
                    entry.qty += 1;
                    row.querySelector('.qty-stepper span').textContent = String(entry.qty);
                    M.renderOdometer(row.querySelector('[data-line-odo]'), formatPrice(part.price * entry.qty));
                    updateHeaderCounts();
                    updateCartTotalOdo();
                } else {
                    toast.push({ title: 'Max stock reached', desc: `${part.stockCount} available.`, type: 'warning' });
                }
            });

            const holdBtn = row.querySelector('[data-hold-remove]');
            if (holdBtn) {
                M.attachHoldToConfirm(holdBtn, {
                    holdingLabel: 'Hold…',
                    confirmedLabel: 'Removed',
                    onConfirm: () => {
                        M.collapseAndRemove(row, {
                            focusFallback: document.getElementById('cartNavBtn'),
                            onDone: () => {
                                state.cart = state.cart.filter((c) => c.id !== part.id);
                                updateHeaderCounts();
                                updateCartTotalOdo();
                                toast.push({ title: 'High-value part removed', desc: `${part.name} cleared from quote.`, type: 'danger' });
                                if (!state.cart.length) renderCartDrawer();
                            }
                        });
                    }
                });
            }

            row.querySelector('[data-remove-direct]')?.addEventListener('click', () => {
                removeCartItemReversible(row, entry, part);
            });
        });

        updateCartTotalOdo();
    }

    function removeCartItemReversible(row, entry, part) {
        const snapshot = { id: entry.id, qty: entry.qty };
        M.collapseAndRemove(row, {
            focusFallback: document.getElementById('cartNavBtn'),
            onDone: () => {
                state.cart = state.cart.filter((c) => c.id !== part.id);
                updateHeaderCounts();
                updateCartTotalOdo();
                if (!state.cart.length) renderCartDrawer();
                toast.push({
                    title: 'Removed from quote',
                    desc: part.name,
                    type: 'info',
                    onUndo: () => {
                        state.cart.push(snapshot);
                        updateHeaderCounts();
                        renderCartDrawer();
                    }
                });
            }
        });
    }

    function showCartConfirmation(heading, summary) {
        const body = document.getElementById('cartDrawerBody');
        const foot = document.getElementById('cartDrawerFoot');
        foot.style.display = 'none';
        body.innerHTML = `<div class="confirmation-panel">
            ${M.createCheckmarkSvg({ size: 'lg', playing: true, label: heading })}
            <h4>${escapeHtml(heading)}</h4>
            <p>${escapeHtml(summary)}</p>
            <button type="button" class="btn btn-ghost btn-sm" id="backToPartsBtn">Continue Browsing</button>
        </div>`;
        body.querySelector('#backToPartsBtn')?.addEventListener('click', closeAllDrawers);
    }

    /* ------------------------------------------------------------------------
       Detail Drawer (#4 Tabs, #5 Skeleton Handoff, #19 Multi-Angle Gallery)
       ------------------------------------------------------------------------ */
    function openDetailDrawer(kind, id) {
        const titleEl = document.getElementById('detailDrawerTitle');
        const body = document.getElementById('detailDrawerBody');
        const foot = document.getElementById('detailDrawerFoot');
        if (!body || !foot) return;

        let html = '';
        let footHtml = '';

        if (kind === 'car') {
            const car = state.cars.find((c) => c.id === id);
            if (!car) return;
            titleEl.textContent = `${car.year} ${car.make} ${car.model}`;
            html = `
                <div class="m-carousel" id="detailGalleryCarousel">
                    <div class="m-carousel-viewport" style="padding:8px 0 18px;">
                        <div class="m-carousel-track">
                            ${car.gallery.map((g) => `
                                <div class="m-carousel-slide">
                                    <div class="showcase-card" style="min-height:190px;">
                                        <div class="showcase-card-img" style="height:150px;">
                                            ${g.url ? `<img src="${g.url}" alt="${escapeHtml(g.label)}" onerror="this.style.display='none';">` : D.partSchematicSvg(g.kind || 'kit', '#6366f1')}
                                        </div>
                                        <div style="padding:10px 12px;font-size:0.78rem;">
                                            <strong>${escapeHtml(g.label)}</strong> · <span style="color:var(--text-secondary);">${escapeHtml(g.note)}</span>
                                        </div>
                                    </div>
                                </div>`).join('')}
                        </div>
                    </div>
                    <div class="m-carousel-controls">
                        <button type="button" class="m-carousel-btn" data-carousel-prev aria-label="Previous angle"><i class="fas fa-chevron-left"></i></button>
                        <div class="m-carousel-dots"></div>
                        <button type="button" class="m-carousel-btn" data-carousel-next aria-label="Next angle"><i class="fas fa-chevron-right"></i></button>
                    </div>
                </div>
                <div class="m-pill-tabs m-pill-tabs--subtle" id="detailTabs" role="tablist">
                    <span class="m-pill-indicator" aria-hidden="true"></span>
                    <button type="button" class="m-pill-tab is-active" role="tab" aria-selected="true" data-value="overview">Overview</button>
                    <button type="button" class="m-pill-tab" role="tab" aria-selected="false" data-value="fitment">Fitment</button>
                    <button type="button" class="m-pill-tab" role="tab" aria-selected="false" data-value="warranty">Warranty</button>
                    <button type="button" class="m-pill-tab" role="tab" aria-selected="false" data-value="delivery">Delivery</button>
                </div>
                <div class="detail-tab-pane" id="detailTabContent">
                    <strong>${escapeHtml(car.stockCode)}</strong> · VIN <code>${escapeHtml(car.vin)}</code><br>${escapeHtml(car.description)}<br>Price: <strong>${formatPrice(car.price)}</strong> · Mileage: ${escapeHtml(car.mileage)}.
                </div>`;
            footHtml = `<button type="button" class="btn btn-primary btn-full" id="drawerReserveCarBtn" data-motion="magnetic" data-mag-strength="0.2" data-mag-inner="0.12">
                <span class="m-magnetic-inner"><i class="fas fa-key"></i><span>Confirm Reservation</span></span>
            </button>`;
            body.innerHTML = html;
            foot.innerHTML = footHtml;

            const panes = {
                overview: `<strong>${escapeHtml(car.stockCode)}</strong> · VIN <code>${escapeHtml(car.vin)}</code><br>${escapeHtml(car.description)}<br>Price: <strong>${formatPrice(car.price)}</strong> · Mileage: ${escapeHtml(car.mileage)}.`,
                fitment: `Verified OEM parts stock available in Westlands for ${escapeHtml(car.make + ' ' + car.model)}: brake kits, filtration trios, shocks, and ignition sets.`,
                warranty: car.warranty ? 'Includes 12-month powertrain inspection warranty covering engine block, gearbox, and hybrid/cooling seals.' : 'Standard pre-delivery yard inspection certificate included.',
                delivery: 'Ready for Westlands showroom collection or insured flatbed carrier dispatch to Mombasa, Kisumu, Nakuru & Eldoret (24–48h).'
            };
            const detailTabsApi = M.initPillTabs(body.querySelector('#detailTabs'), (val) => {
                body.querySelector('#detailTabContent').innerHTML = panes[val] || panes.overview;
            });
            const detailGalApi = M.initCarouselDepth(body.querySelector('#detailGalleryCarousel'), { slideWidth: 280 });
            setTimeout(() => { detailTabsApi?.refresh(); detailGalApi?.refresh(); }, 80);
            M.initMagneticButtons(foot);
            foot.querySelector('#drawerReserveCarBtn')?.addEventListener('click', () => {
                selectCarForCalculator(car);
                closeAllDrawers();
                toast.push({ title: 'Part Reserved / Vehicle Held', desc: `${car.year} ${car.make} ${car.model} loaded into Reservation Estimator.`, type: 'success' });
                document.getElementById('calculator')?.scrollIntoView({ behavior: 'smooth' });
            });
        } else if (kind === 'part') {
            const part = state.parts.find((p) => p.id === id);
            if (!part) return;
            titleEl.textContent = part.name;
            html = `
                <div class="m-carousel" id="detailGalleryCarousel">
                    <div class="m-carousel-viewport" style="padding:8px 0 18px;">
                        <div class="m-carousel-track">
                            ${[
                                { label: 'Primary Schematic', kind: part.schema },
                                { label: 'Exploded Mounting View', kind: 'kit' },
                                { label: 'Hardware & Seals', kind: 'filter' }
                            ].map((g) => `
                                <div class="m-carousel-slide">
                                    <div class="showcase-card"><div class="part-visual">${D.partSchematicSvg(g.kind, '#6366f1')}</div>
                                    <div style="padding:10px 12px;font-size:0.78rem;"><strong>${escapeHtml(g.label)}</strong> · ${escapeHtml(part.oem)}</div></div>
                                </div>`).join('')}
                        </div>
                    </div>
                    <div class="m-carousel-controls">
                        <button type="button" class="m-carousel-btn" data-carousel-prev aria-label="Previous angle"><i class="fas fa-chevron-left"></i></button>
                        <div class="m-carousel-dots"></div>
                        <button type="button" class="m-carousel-btn" data-carousel-next aria-label="Next angle"><i class="fas fa-chevron-right"></i></button>
                    </div>
                </div>
                <div class="m-pill-tabs m-pill-tabs--subtle" id="detailTabs" role="tablist">
                    <span class="m-pill-indicator" aria-hidden="true"></span>
                    <button type="button" class="m-pill-tab is-active" role="tab" aria-selected="true" data-value="overview">Overview</button>
                    <button type="button" class="m-pill-tab" role="tab" aria-selected="false" data-value="fitment">Fitment</button>
                    <button type="button" class="m-pill-tab" role="tab" aria-selected="false" data-value="warranty">Warranty</button>
                    <button type="button" class="m-pill-tab" role="tab" aria-selected="false" data-value="delivery">Delivery</button>
                </div>
                <div class="detail-tab-pane" id="detailTabContent">${escapeHtml(part.description)}</div>`;
            footHtml = `<button type="button" class="btn btn-primary btn-full" id="drawerAddPartBtn"><i class="fas fa-cart-plus"></i><span>Order Part · ${formatPrice(part.price)}</span></button>`;
            body.innerHTML = html;
            foot.innerHTML = footHtml;

            const panes = {
                overview: `${escapeHtml(part.description)}<br><strong>OEM:</strong> ${escapeHtml(part.oem)} · <strong>Stock:</strong> ${part.stockCount}`,
                fitment: `Direct bolt-on fitment verified for: <strong>${escapeHtml(part.fits.join(', '))}</strong>.`,
                warranty: escapeHtml(part.warrantyTerms),
                delivery: escapeHtml(part.delivery)
            };
            const detailTabsApi = M.initPillTabs(body.querySelector('#detailTabs'), (val) => {
                body.querySelector('#detailTabContent').innerHTML = panes[val] || panes.overview;
            });
            const detailGalApi = M.initCarouselDepth(body.querySelector('#detailGalleryCarousel'), { slideWidth: 280 });
            setTimeout(() => { detailTabsApi?.refresh(); detailGalApi?.refresh(); }, 80);
            foot.querySelector('#drawerAddPartBtn')?.addEventListener('click', () => {
                addToCart(part.id);
                openDrawer('cartDrawer');
            });
        } else if (kind === 'order') {
            const ord = state.orders.find((o) => o.id === id);
            if (!ord) return;
            titleEl.textContent = `Order ${ord.id}`;
            body.innerHTML = `
                <div class="detail-tab-pane">
                    <strong>${escapeHtml(ord.customer)}</strong> · ${escapeHtml(ord.date)}<br>
                    ${escapeHtml(ord.summary)}<br>
                    Vehicle: ${escapeHtml(ord.vehicle)}<br>
                    Status: <span class="desk-badge">${escapeHtml(ord.status)}</span><br>
                    Total: <strong class="tabular-nums">${formatPrice(ord.total)}</strong>
                </div>
                <div style="display:flex;align-items:center;justify-content:space-between;">
                    <span class="desk-hint">Assigned specialists</span>
                    ${M.renderAvatarFanOut(ord.team, { small: true, label: 'Order specialists' })}
                </div>`;
            foot.innerHTML = `<button type="button" class="btn btn-ghost btn-full" id="drawerInvoiceBtn"><i class="fas fa-file-arrow-down"></i><span>Download Invoice</span></button>`;
            foot.querySelector('#drawerInvoiceBtn')?.addEventListener('click', () => downloadInvoice(ord.summary, ord.id, ord.total));
        }

        openDrawer('detailDrawer');
        M.applySkeletonHandoff(body, 'drawer', 190);
    }

    /* ------------------------------------------------------------------------
       VIN Fitment Checker (#5, #6, #13, #18)
       ------------------------------------------------------------------------ */
    function runVinLookup(rawVin, { silent = false } = {}) {
        const vin = String(rawVin || '').trim().toUpperCase();
        const statusHeader = document.getElementById('fitmentStatusHeader');
        const statusIcon = document.getElementById('fitmentStatusIcon');
        const statusTitle = document.getElementById('fitmentStatusTitle');
        const decodedEl = document.getElementById('fitmentDecodedCode');
        const resultsGrid = document.getElementById('fitmentResultsGrid');

        function paintResults() {
            const match = D.vinDatabase[vin];
            if (match) {
                statusHeader.classList.add('is-verified');
                statusIcon.innerHTML = M.createCheckmarkSvg({ size: 'md', playing: !silent, settled: silent, label: 'VIN Fitment Verified' });
                if (silent) {
                    statusTitle.textContent = 'Exact Fit Confirmed';
                    decodedEl.textContent = `${vin} · ${match.vehicle}`;
                } else {
                    M.textDecode(statusTitle, 'Exact Fit Confirmed', { duration: 440 });
                    M.textDecode(decodedEl, `${vin} · ${match.vehicle}`, { duration: 480 });
                }

                const matchedParts = match.partIds.map((id) => state.parts.find((p) => p.id === id)).filter(Boolean);
                resultsGrid.innerHTML = matchedParts.map((part) => `
                    <div class="fitment-row">
                        <div class="fitment-row-icon">${D.partSchematicSvg(part.schema, '#10b981')}</div>
                        <div class="fitment-row-info">
                            <div class="fitment-row-name">${escapeHtml(part.name)}</div>
                            <div class="fitment-row-sub">${escapeHtml(part.oem)} · <span class="tabular-nums">${part.stockCount}</span> in stock · <span class="tabular-nums">${formatPrice(part.price)}</span></div>
                        </div>
                        <button type="button" class="btn btn-primary btn-sm" data-fit-add="${part.id}">Order</button>
                    </div>`).join('');

                resultsGrid.querySelectorAll('[data-fit-add]').forEach((b) => {
                    b.addEventListener('click', () => addToCart(b.dataset.fitAdd));
                });

                if (!silent) {
                    resultsGrid.querySelectorAll('.fitment-row').forEach((row, i) => {
                        M.applySkeletonHandoff(row, 'fitment-row', 110 + i * 55);
                    });
                    toast.push({ title: 'VIN matched', desc: `${matchedParts.length} verified parts found for ${match.vehicle}.`, type: 'success' });
                }
            } else {
                statusHeader.classList.remove('is-verified');
                statusIcon.innerHTML = '<i class="fas fa-circle-question" style="color:var(--accent-amber);"></i>';
                M.textDecode(statusTitle, 'Manual Match Needed', { duration: 360 });
                decodedEl.textContent = vin ? `${vin} — Try a sample VIN chip` : 'Enter a 17-character VIN';
                resultsGrid.innerHTML = `<div class="desk-empty">No instant catalog record for <code>${escapeHtml(vin)}</code>. Upload your logbook photo for specialist lookup.</div>`;
            }
        }

        if (silent) {
            paintResults();
            return;
        }

        statusHeader.classList.remove('is-verified');
        statusIcon.innerHTML = '<i class="fas fa-spinner fa-spin"></i>';
        M.textDecode(statusTitle, 'Checking...', { duration: 300 });
        M.textDecode(decodedEl, vin || 'UNKNOWN-CHASSIS', { duration: 420 });

        progressButtons.fitment?.start(null, { doneText: 'Verified' });
        setTimeout(paintResults, 580);
    }

    /* ------------------------------------------------------------------------
       Calculator (#9, #12, #3)
       ------------------------------------------------------------------------ */
    function selectCarForCalculator(car) {
        state.calcVehicle = car;
        document.getElementById('calcVehicleName').textContent = `${car.year} ${car.make} ${car.model}`;
        document.getElementById('calcVehiclePrice').textContent = formatPrice(car.price);
        updateCalculatorOutputs();
    }

    function updateCalculatorOutputs() {
        const car = state.calcVehicle || state.cars[2];
        const pct = Number(document.getElementById('depositPctSlider').value || 30);
        const months = Number(document.getElementById('termMonthsSlider').value || 36);
        const deposit = Math.round(car.price * (pct / 100));
        const principal = car.price - deposit;
        const r = 0.135 / 12;
        const monthly = Math.round((principal * r * Math.pow(1 + r, months)) / (Math.pow(1 + r, months) - 1));
        M.renderOdometer(document.getElementById('calcDepositOdo'), formatPrice(deposit));
        M.renderOdometer(document.getElementById('calcMonthlyOdo'), formatPrice(monthly));
    }

    /* ------------------------------------------------------------------------
       Yard & Inventory Desk Lists (#2, #14, #15, #17, #20)
       ------------------------------------------------------------------------ */
    function gripHandleHtml(ariaLabel) {
        return `<button type="button" class="m-drag-handle" aria-label="${escapeHtml(ariaLabel)}" title="Drag or press Space + Arrow keys to reorder">
            <span></span><span></span><span></span><span></span><span></span><span></span>
        </button>`;
    }

    function renderBuildList() {
        const list = document.getElementById('buildList');
        if (!list) return;
        list.innerHTML = '';

        if (!state.buildList.length) {
            list.innerHTML = `<div class="desk-empty">Saved build list is empty. Add parts from the catalog menu to plan installation order.</div>`;
            updateBuildTotalOdo();
            return;
        }

        state.buildList.forEach((item) => {
            const row = document.createElement('div');
            row.className = 'm-drag-item';
            row.dataset.id = item.id;
            row.innerHTML = `
                ${gripHandleHtml(`Reorder ${item.title}`)}
                <div class="desk-row-body">
                    <div class="desk-row-title">${escapeHtml(item.title)}</div>
                    <div class="desk-row-meta">
                        <span class="part-oem">${escapeHtml(item.oem)}</span>
                        <span>${escapeHtml(item.stage)}</span>
                        <span class="tabular-nums">${formatPrice(item.price)}</span>
                    </div>
                </div>
                <div class="desk-row-right">
                    ${item.highValue ? '<span class="desk-badge desk-badge--amber">High Value</span>' : ''}
                    ${item.highValue
                        ? `<button type="button" class="m-hold-btn m-hold-btn--compact" data-hold-del>
                                <span class="m-hold-fill"></span>
                                <span class="m-hold-content"><i class="fas fa-trash-alt"></i><span class="m-hold-text">Hold Remove</span></span>
                           </button>`
                        : `<button type="button" class="icon-btn" data-del-build aria-label="Remove ${escapeHtml(item.title)}"><i class="fas fa-trash-alt m-collapse-trash-icon"></i></button>`}
                </div>`;
            list.appendChild(row);

            const holdBtn = row.querySelector('[data-hold-del]');
            if (holdBtn) {
                M.attachHoldToConfirm(holdBtn, {
                    holdingLabel: 'Hold…',
                    confirmedLabel: 'Removed',
                    onConfirm: () => {
                        M.collapseAndRemove(row, {
                            focusFallback: document.getElementById('clearBuildHoldBtn'),
                            onDone: () => {
                                state.buildList = state.buildList.filter((b) => b.id !== item.id);
                                updateBuildTotalOdo();
                                toast.push({ title: 'High-value build item removed', desc: item.title, type: 'danger' });
                                if (!state.buildList.length) renderBuildList();
                            }
                        });
                    }
                });
            }

            row.querySelector('[data-del-build]')?.addEventListener('click', () => {
                const snap = Object.assign({}, item);
                M.collapseAndRemove(row, {
                    focusFallback: document.getElementById('clearBuildHoldBtn'),
                    onDone: () => {
                        state.buildList = state.buildList.filter((b) => b.id !== item.id);
                        updateBuildTotalOdo();
                        if (!state.buildList.length) renderBuildList();
                        toast.push({
                            title: 'Removed from build list',
                            desc: item.title,
                            type: 'info',
                            onUndo: () => {
                                state.buildList.push(snap);
                                renderBuildList();
                            }
                        });
                    }
                });
            });
        });

        M.initDragList(list, {
            onReorder: (ids) => {
                state.buildList.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id));
                toast.push({ title: 'Build order updated', desc: 'Install sequence rearranged.', type: 'info' });
            }
        });
        updateBuildTotalOdo();
    }

    function renderPickQueue() {
        const list = document.getElementById('pickQueueList');
        if (!list) return;
        list.innerHTML = state.pickQueue.map((item) => `
            <div class="m-drag-item" data-id="${item.id}">
                ${gripHandleHtml(`Reorder ${item.title}`)}
                <div class="desk-row-body">
                    <div class="desk-row-title">${escapeHtml(item.title)}</div>
                    <div class="desk-row-meta">
                        <span>${escapeHtml(item.bin)}</span>
                        <span class="tabular-nums">Qty: ${item.qty}</span>
                        <span>${escapeHtml(item.orderRef)}</span>
                    </div>
                </div>
                <span class="desk-badge ${item.priority === 'Urgent' ? 'desk-badge--red' : item.priority === 'Same-Day' ? 'desk-badge--amber' : ''}">${escapeHtml(item.priority)}</span>
            </div>`).join('');

        M.initDragList(list, {
            onReorder: (ids) => {
                state.pickQueue.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id));
                toast.push({ title: 'Pick queue updated', desc: 'Warehouse sequence saved locally.', type: 'info' });
            }
        });
    }

    function renderPriorityJobs() {
        const list = document.getElementById('priorityJobsList');
        if (!list) return;
        list.innerHTML = state.priorityJobs.map((job) => `
            <div class="m-drag-item" data-id="${job.id}">
                ${gripHandleHtml(`Reorder ${job.title}`)}
                <div class="desk-row-body">
                    <div class="desk-row-title">${escapeHtml(job.title)}</div>
                    <div class="desk-row-meta">
                        <span>${escapeHtml(job.status)}</span>
                        <span>ETA: ${escapeHtml(job.eta)}</span>
                    </div>
                </div>
                ${M.renderAvatarFanOut([job.assignee], { small: true, label: job.assignee.name })}
            </div>`).join('');

        M.initDragList(list, {
            onReorder: (ids) => {
                state.priorityJobs.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id));
                toast.push({ title: 'Job priority updated', desc: 'Bay queue reordered.', type: 'info' });
            }
        });
    }

    function renderYardOrders() {
        const host = document.getElementById('yardOrdersList');
        if (!host) return;
        host.innerHTML = '';

        if (!state.orders.length) {
            host.innerHTML = `<div class="desk-empty">All yard orders cleared.</div>`;
            return;
        }

        state.orders.forEach((ord) => {
            const row = document.createElement('div');
            row.className = 'm-swipe-row';
            row.innerHTML = `
                <div class="m-swipe-actions">
                    <button type="button" class="m-swipe-action-btn m-swipe-action--dispatch" data-act="dispatch"><i class="fas fa-truck-fast"></i><span>Dispatch</span></button>
                    <button type="button" class="m-swipe-action-btn m-swipe-action--archive" data-act="archive"><i class="fas fa-box-archive"></i><span>Archive</span></button>
                    <button type="button" class="m-swipe-action-btn m-swipe-action--remove" data-act="remove"><i class="fas fa-trash-alt"></i><span>Remove</span></button>
                </div>
                <div class="m-swipe-front" tabindex="0">
                    <div class="desk-row-body">
                        <div class="desk-row-title">${escapeHtml(ord.id)} · ${escapeHtml(ord.customer)}</div>
                        <div class="desk-row-meta">
                            <span>${escapeHtml(ord.summary)}</span>
                            <span class="tabular-nums">${formatPrice(ord.total)}</span>
                        </div>
                    </div>
                    <div class="desk-row-right">
                        <span class="desk-badge ${ord.status === 'Dispatched' ? 'desk-badge--green' : ''}">${escapeHtml(ord.status)}</span>
                        <button type="button" class="icon-btn" data-ord-menu aria-label="Order actions" aria-haspopup="menu" aria-expanded="false"><i class="fas fa-ellipsis-h"></i></button>
                        <button type="button" class="m-swipe-toggle-btn" aria-label="Toggle row actions" aria-expanded="false"><i class="fas fa-chevron-left"></i></button>
                    </div>
                </div>`;
            host.appendChild(row);
            const swipeCtrl = M.initSwipeRow(row);

            row.querySelector('[data-act="dispatch"]')?.addEventListener('click', () => {
                ord.status = 'Dispatched';
                swipeCtrl?.close();
                renderYardOrders();
                toast.push({ title: 'Order dispatched', desc: `${ord.id} handed to courier.`, type: 'success' });
            });

            row.querySelector('[data-act="archive"]')?.addEventListener('click', () => {
                M.collapseAndRemove(row, {
                    onDone: () => {
                        state.orders = state.orders.filter((o) => o.id !== ord.id);
                        state.archivedInquiries.unshift({ id: ord.id, client: ord.customer, subject: ord.summary, date: 'Today' });
                        renderArchivedInquiries();
                        if (!state.orders.length) renderYardOrders();
                        toast.push({ title: 'Order archived', desc: `${ord.id} moved to Archived tab.`, type: 'info' });
                    }
                });
            });

            row.querySelector('[data-act="remove"]')?.addEventListener('click', () => {
                swipeCtrl?.close();
                toast.push({
                    title: 'Confirm order cancellation',
                    desc: `Use ••• menu or hold Cancel button to cancel ${ord.id} safely.`,
                    type: 'warning'
                });
                openOrderCancelPrompt(row, ord);
            });

            row.querySelector('[data-ord-menu]')?.addEventListener('click', (e) => {
                M.openOriginMenu(e.currentTarget, [
                    { label: 'View Order Drawer', icon: 'fas fa-folder-open', onClick: () => openDetailDrawer('order', ord.id) },
                    { label: 'Share Spec Sheet', icon: 'fas fa-share-nodes', onClick: () => shareSpecSheet(ord.summary, ord.id) },
                    { label: 'Download Invoice', icon: 'fas fa-file-arrow-down', onClick: () => downloadInvoice(ord.summary, ord.id, ord.total) },
                    { separator: true },
                    { label: 'Cancel Order (Hold Required)', icon: 'fas fa-ban', danger: true, onClick: () => openOrderCancelPrompt(row, ord) }
                ]);
            });
        });
    }

    function openOrderCancelPrompt(rowEl, ord) {
        const right = rowEl.querySelector('.desk-row-right');
        if (!right || right.querySelector('[data-inline-hold]')) return;
        const holdBtn = document.createElement('button');
        holdBtn.type = 'button';
        holdBtn.className = 'm-hold-btn m-hold-btn--compact';
        holdBtn.dataset.inlineHold = '1';
        holdBtn.innerHTML = `<span class="m-hold-fill"></span><span class="m-hold-content"><i class="fas fa-ban"></i><span class="m-hold-text">Hold Cancel</span></span>`;
        right.prepend(holdBtn);
        M.attachHoldToConfirm(holdBtn, {
            holdingLabel: 'Hold…',
            confirmedLabel: 'Cancelled',
            onConfirm: () => {
                M.collapseAndRemove(rowEl, {
                    onDone: () => {
                        state.orders = state.orders.filter((o) => o.id !== ord.id);
                        if (!state.orders.length) renderYardOrders();
                        toast.push({ title: 'Order cancelled', desc: `${ord.id} removed.`, type: 'danger' });
                    }
                });
            }
        });
        holdBtn.focus();
    }

    function renderQuoteRequests() {
        const host = document.getElementById('quoteRequestsList');
        if (!host) return;
        host.innerHTML = '';

        if (!state.quoteRequests.length) {
            host.innerHTML = `<div class="desk-empty">No pending quote requests.</div>`;
            return;
        }

        state.quoteRequests.forEach((qt) => {
            const row = document.createElement('div');
            row.className = 'm-swipe-row';
            row.innerHTML = `
                <div class="m-swipe-actions">
                    <button type="button" class="m-swipe-action-btn m-swipe-action--dispatch" data-act="dispatch"><i class="fas fa-paper-plane"></i><span>Dispatch</span></button>
                    <button type="button" class="m-swipe-action-btn m-swipe-action--archive" data-act="archive"><i class="fas fa-box-archive"></i><span>Archive</span></button>
                </div>
                <div class="m-swipe-front" tabindex="0">
                    <div class="desk-row-body">
                        <div class="desk-row-title">${escapeHtml(qt.id)} · ${escapeHtml(qt.client)}</div>
                        <div class="desk-row-meta">
                            <span>${escapeHtml(qt.items)}</span>
                            <span class="tabular-nums">${formatPrice(qt.total)}</span>
                        </div>
                    </div>
                    <div class="desk-row-right">
                        ${M.renderAvatarFanOut(qt.team, { small: true, label: 'Quote specialists' })}
                        <button type="button" class="m-hold-btn m-hold-btn--compact" data-cancel-qt>
                            <span class="m-hold-fill"></span>
                            <span class="m-hold-content"><i class="fas fa-xmark"></i><span class="m-hold-text">Hold Cancel</span></span>
                        </button>
                        <button type="button" class="m-swipe-toggle-btn" aria-label="Toggle quote actions" aria-expanded="false"><i class="fas fa-chevron-left"></i></button>
                    </div>
                </div>`;
            host.appendChild(row);
            const swipeCtrl = M.initSwipeRow(row);

            M.attachHoldToConfirm(row.querySelector('[data-cancel-qt]'), {
                holdingLabel: 'Hold…',
                confirmedLabel: 'Cancelled',
                onConfirm: () => {
                    M.collapseAndRemove(row, {
                        onDone: () => {
                            state.quoteRequests = state.quoteRequests.filter((q) => q.id !== qt.id);
                            if (!state.quoteRequests.length) renderQuoteRequests();
                            toast.push({ title: 'Quote cancelled', desc: `${qt.id} removed.`, type: 'danger' });
                        }
                    });
                }
            });

            row.querySelector('[data-act="dispatch"]')?.addEventListener('click', () => {
                swipeCtrl?.close();
                toast.push({ title: 'Quote dispatched', desc: `Sent PDF quote to ${qt.client}.`, type: 'success' });
            });
            row.querySelector('[data-act="archive"]')?.addEventListener('click', () => {
                M.collapseAndRemove(row, {
                    onDone: () => {
                        state.quoteRequests = state.quoteRequests.filter((q) => q.id !== qt.id);
                        state.archivedInquiries.unshift({ id: qt.id, client: qt.client, subject: qt.items, date: 'Today' });
                        renderArchivedInquiries();
                        if (!state.quoteRequests.length) renderQuoteRequests();
                    }
                });
            });
        });
    }

    function renderWishlistRows() {
        const host = document.getElementById('wishlistRowsList');
        if (!host) return;
        host.innerHTML = '';

        const keys = Array.from(state.wishlist);
        if (!keys.length) {
            host.innerHTML = `<div class="desk-empty">No saved cars or parts yet. Tap any heart icon to fill it!</div>`;
            return;
        }

        keys.forEach((key) => {
            const isCar = key.startsWith('CAR-');
            const obj = isCar ? state.cars.find((c) => `CAR-${c.id}` === key) : state.parts.find((p) => p.id === key);
            if (!obj) return;
            const title = isCar ? `${obj.year} ${obj.make} ${obj.model}` : obj.name;
            const row = document.createElement('div');
            row.className = 'm-swipe-row';
            row.innerHTML = `
                <div class="m-swipe-actions">
                    ${!isCar ? `<button type="button" class="m-swipe-action-btn m-swipe-action--quote" data-act="quote"><i class="fas fa-cart-plus"></i><span>Quote</span></button>` : ''}
                    <button type="button" class="m-swipe-action-btn m-swipe-action--remove" data-act="remove"><i class="fas fa-trash-alt"></i><span>Remove</span></button>
                </div>
                <div class="m-swipe-front" tabindex="0">
                    <div class="desk-row-body">
                        <div class="desk-row-title">${escapeHtml(title)}</div>
                        <div class="desk-row-meta">
                            <span>${isCar ? 'Vehicle' : escapeHtml(obj.oem)}</span>
                            <span class="tabular-nums">${formatPrice(obj.price)}</span>
                        </div>
                    </div>
                    <button type="button" class="m-swipe-toggle-btn" aria-label="Toggle wishlist actions" aria-expanded="false"><i class="fas fa-chevron-left"></i></button>
                </div>`;
            host.appendChild(row);
            M.initSwipeRow(row);

            row.querySelector('[data-act="quote"]')?.addEventListener('click', () => addToCart(obj.id));
            row.querySelector('[data-act="remove"]')?.addEventListener('click', () => {
                M.collapseAndRemove(row, {
                    onDone: () => {
                        state.wishlist.delete(key);
                        updateHeaderCounts();
                        if (!state.wishlist.size) renderWishlistRows();
                        toast.push({
                            title: 'Removed from shortlist',
                            desc: title,
                            type: 'info',
                            onUndo: () => {
                                state.wishlist.add(key);
                                updateHeaderCounts();
                                renderWishlistRows();
                            }
                        });
                    }
                });
            });
        });
    }

    function renderArchivedInquiries() {
        const host = document.getElementById('archivedInquiriesList');
        if (!host) return;
        host.innerHTML = '';

        if (!state.archivedInquiries.length) {
            host.innerHTML = `<div class="desk-empty">Archive is empty.</div>`;
            return;
        }

        state.archivedInquiries.forEach((item) => {
            const row = document.createElement('div');
            row.className = 'm-drag-item';
            row.innerHTML = `
                <div class="desk-row-body">
                    <div class="desk-row-title">${escapeHtml(item.id)} · ${escapeHtml(item.client)}</div>
                    <div class="desk-row-meta"><span>${escapeHtml(item.subject)}</span><span>${escapeHtml(item.date)}</span></div>
                </div>
                <button type="button" class="icon-btn" data-del-arc aria-label="Delete archived inquiry ${escapeHtml(item.id)}"><i class="fas fa-trash-alt m-collapse-trash-icon"></i></button>`;
            host.appendChild(row);

            row.querySelector('[data-del-arc]')?.addEventListener('click', () => {
                const snap = Object.assign({}, item);
                M.collapseAndRemove(row, {
                    onDone: () => {
                        state.archivedInquiries = state.archivedInquiries.filter((a) => a.id !== item.id);
                        if (!state.archivedInquiries.length) renderArchivedInquiries();
                        toast.push({
                            title: 'Archived inquiry cleared',
                            desc: item.client,
                            type: 'info',
                            onUndo: () => {
                                state.archivedInquiries.unshift(snap);
                                renderArchivedInquiries();
                            }
                        });
                    }
                });
            });
        });
    }

    /* ------------------------------------------------------------------------
       #8 Search Expand Query Handler
       ------------------------------------------------------------------------ */
    function handleHeaderSearch(query, resultsEl) {
        const q = String(query || '').trim().toLowerCase();
        if (!q || !resultsEl) {
            resultsEl?.classList.remove('is-open');
            return;
        }

        const matchedParts = state.parts.filter((p) =>
            p.name.toLowerCase().includes(q) || p.oem.toLowerCase().includes(q) || p.fits.some((f) => f.toLowerCase().includes(q))
        );
        const matchedCars = state.cars.filter((c) =>
            `${c.year} ${c.make} ${c.model}`.toLowerCase().includes(q) || c.stockCode.toLowerCase().includes(q)
        );

        let html = '';
        if (matchedParts.length) {
            html += `<div class="search-res-group">Parts &amp; OEM Codes</div>`;
            html += matchedParts.slice(0, 4).map((p) => `
                <button type="button" class="search-res-item" data-search-kind="part" data-search-id="${p.id}">
                    <div><div>${escapeHtml(p.name)}</div><div class="search-res-meta">${escapeHtml(p.oem)} · ${p.stockCount} in stock</div></div>
                    <span class="search-res-price">${formatPrice(p.price)}</span>
                </button>`).join('');
        }
        if (matchedCars.length) {
            html += `<div class="search-res-group">Vehicles</div>`;
            html += matchedCars.slice(0, 3).map((c) => `
                <button type="button" class="search-res-item" data-search-kind="car" data-search-id="${c.id}">
                    <div><div>${escapeHtml(c.year + ' ' + c.make + ' ' + c.model)}</div><div class="search-res-meta">${escapeHtml(c.stockCode)} · ${escapeHtml(c.mileage)}</div></div>
                    <span class="search-res-price">${formatPrice(c.price)}</span>
                </button>`).join('');
        }
        if (!html) {
            html = `<div class="desk-empty" style="padding:18px;border:0;">No matches for "${escapeHtml(query)}".</div>`;
        }

        resultsEl.innerHTML = html;
        resultsEl.classList.add('is-open');

        resultsEl.querySelectorAll('.search-res-item').forEach((btn) => {
            btn.addEventListener('click', () => {
                resultsEl.classList.remove('is-open');
                openDetailDrawer(btn.dataset.searchKind, btn.dataset.searchKind === 'car' ? Number(btn.dataset.searchId) : btn.dataset.searchId);
            });
        });
    }

    /* ------------------------------------------------------------------------
       Bootstrap
       ------------------------------------------------------------------------ */
    document.addEventListener('DOMContentLoaded', () => {
        // Loading screen fade
        window.addEventListener('load', () => {
            const screen = document.getElementById('loadingScreen');
            setTimeout(() => {
                screen?.classList.add('hidden');
                setTimeout(() => { if (screen) screen.style.display = 'none'; }, 580);
                // #13 Hero Headline reveal once screen clears
                M.textDecode(document.getElementById('heroHeadline'), 'Precision Cars & Genuine Parts', { duration: 540 });
            }, 650);
        });

        // #11 Dark Mode Wipe
        M.initThemeToggle(document.getElementById('themeToggleBtn'), {
            onToggle: (theme) => toast.push({ title: `${theme === 'light' ? 'Light' : 'Dark'} theme active`, desc: 'Preference saved automatically.', type: 'info', duration: 2400 })
        });

        // #8 Search Expand
        M.initSearchExpand(document.getElementById('headerSearch'), { onQuery: handleHeaderSearch });

        // #15 Avatar Fan-Out stacks
        document.getElementById('heroBuyerReviews').innerHTML = M.renderAvatarFanOut(D.buyerReviews, { small: true, label: 'Verified buyer reviews' });
        document.getElementById('deskSpecialistsStack').innerHTML = M.renderAvatarFanOut(D.specialists, { label: 'Assigned yard specialists' });

        // #6 Button to Progress controls (initialized before #3 Magnetic so inner wrapper stays live)
        progressButtons.fitment = M.initProgressButton(document.getElementById('checkFitmentBtn'), { doneText: 'Verified' });
        progressButtons.upload = M.initProgressButton(document.getElementById('uploadLogbookBtn'), { doneText: 'Uploaded' });
        progressButtons.submitOrder = M.initProgressButton(document.getElementById('submitOrderBtn'), { doneText: 'Order Sent' });
        progressButtons.requestQuote = M.initProgressButton(document.getElementById('requestQuoteDrawerBtn'), { doneText: 'Quote Sent' });
        progressButtons.inquiry = M.initProgressButton(document.getElementById('submitInquiryBtn'), { doneText: 'Inquiry Sent' });

        // #3 Magnetic Buttons (static DOM)
        M.initMagneticButtons(document);

        // #1 Toggle Squash
        M.initToggleSquash(document);

        // #7 Origin Aware Menus for selects
        ['makeFilter', 'priceFilter', 'yearFilter', 'carSortFilter', 'partVehicleFilter', 'partSortFilter'].forEach((id) => {
            M.upgradeSelectToOriginMenu(document.getElementById(id), { align: 'start' });
        });

        // #9 Velocity Tilt Sliders
        carPriceSlider = M.initVelocitySlider(document.getElementById('carPriceSliderWrap'), {
            formatValue: (v) => formatPrice(v),
            onChange: () => filterCars(false)
        });
        carMileageSlider = M.initVelocitySlider(document.getElementById('carMileageSliderWrap'), {
            formatValue: (v) => `${Number(v).toLocaleString('en-KE')} km`,
            onChange: () => filterCars(false)
        });
        partPriceSlider = M.initVelocitySlider(document.getElementById('partPriceSliderWrap'), {
            formatValue: (v) => formatPrice(v),
            onChange: () => filterParts(false)
        });
        depositSlider = M.initVelocitySlider(document.getElementById('depositSliderWrap'), {
            formatValue: (v) => `${v}%`,
            onChange: updateCalculatorOutputs
        });
        termSlider = M.initVelocitySlider(document.getElementById('termSliderWrap'), {
            formatValue: (v) => `${v} mo`,
            onChange: updateCalculatorOutputs
        });

        // #4 Tap Pill Glide tabs
        M.initPillTabs(document.getElementById('partsCategoryTabs'), (val) => {
            state.partCategory = val;
            filterParts(true);
        });
        M.initPillTabs(document.getElementById('partsConditionTabs'), (val) => {
            state.partCondition = val;
            filterParts(true);
        });
        deskTabsApi = M.initPillTabs(document.getElementById('deskTabs'), (val) => {
            document.querySelectorAll('.desk-panel').forEach((p) => p.classList.toggle('is-active', p.dataset.panel === val));
        });

        // #2 Hold to Confirm — Clear Saved Build
        M.attachHoldToConfirm(document.getElementById('clearBuildHoldBtn'), {
            holdingLabel: 'Keep holding to clear…',
            confirmedLabel: 'Build Cleared',
            onConfirm: () => {
                const items = Array.from(document.querySelectorAll('#buildList > .m-drag-item'));
                if (!items.length) return;
                items.forEach((el, idx) => {
                    setTimeout(() => M.collapseAndRemove(el), idx * 55);
                });
                setTimeout(() => {
                    state.buildList = [];
                    renderBuildList();
                    toast.push({ title: 'Saved build cleared', desc: 'All staged parts removed.', type: 'danger' });
                }, items.length * 55 + 480);
            }
        });

        // Filter listeners
        ['makeFilter', 'priceFilter', 'yearFilter', 'carSortFilter', 'carInStockToggle', 'carWarrantyToggle', 'carConditionToggle'].forEach((id) => {
            document.getElementById(id)?.addEventListener('change', () => filterCars(true));
        });
        ['partInStockToggle', 'partOemToggle', 'partNewOnlyToggle', 'partWarrantyToggle', 'partVehicleFilter', 'partSortFilter'].forEach((id) => {
            document.getElementById(id)?.addEventListener('change', () => filterParts(true));
        });

        // Navbar controls
        document.getElementById('cartNavBtn')?.addEventListener('click', () => {
            renderCartDrawer();
            openDrawer('cartDrawer');
        });
        document.getElementById('heroQuoteBtn')?.addEventListener('click', () => {
            renderCartDrawer();
            openDrawer('cartDrawer');
        });
        document.getElementById('wishlistNavBtn')?.addEventListener('click', () => {
            deskTabsApi?.setValue('quotes', false);
            document.getElementById('desk')?.scrollIntoView({ behavior: 'smooth' });
        });
        document.getElementById('drawerBackdrop')?.addEventListener('click', closeAllDrawers);
        document.querySelectorAll('[data-close-drawer]').forEach((b) => b.addEventListener('click', closeAllDrawers));
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && !document.querySelector('.m-origin-menu.is-open')) {
                closeAllDrawers();
            }
        });

        // Mobile menu
        const hamburger = document.getElementById('hamburgerBtn');
        const navMenu = document.getElementById('navMenu');
        hamburger?.addEventListener('click', () => {
            const open = hamburger.classList.toggle('active');
            navMenu?.classList.toggle('active', open);
            hamburger.setAttribute('aria-expanded', String(open));
        });
        document.querySelectorAll('.nav-link').forEach((link) => {
            link.addEventListener('click', () => {
                hamburger?.classList.remove('active');
                navMenu?.classList.remove('active');
                hamburger?.setAttribute('aria-expanded', 'false');
            });
        });

        // Header scroll state
        const header = document.querySelector('.header');
        window.addEventListener('scroll', () => {
            header?.classList.toggle('scrolled', window.scrollY > 80);
        }, { passive: true });

        // Fitment lookup & file upload progress
        document.getElementById('checkFitmentBtn')?.addEventListener('click', () => {
            runVinLookup(document.getElementById('vinInput').value);
        });
        document.querySelectorAll('.vin-chip').forEach((chip) => {
            chip.addEventListener('click', () => {
                document.getElementById('vinInput').value = chip.dataset.vin;
                runVinLookup(chip.dataset.vin);
            });
        });

        const fileInput = document.getElementById('logbookFileInput');
        document.getElementById('uploadLogbookBtn')?.addEventListener('click', () => fileInput?.click());
        fileInput?.addEventListener('change', () => {
            const file = fileInput.files && fileInput.files[0];
            if (!file) return;
            const statusEl = document.getElementById('logbookStatus');
            progressButtons.upload.start((setProgress) => new Promise((resolve) => {
                const reader = new FileReader();
                let realDone = false;
                reader.onprogress = (ev) => {
                    if (ev.lengthComputable) setProgress(Math.min(85, (ev.loaded / ev.total) * 85));
                };
                reader.onloadend = () => {
                    realDone = true;
                    let pct = 85;
                    const step = () => {
                        pct += 5;
                        setProgress(Math.min(100, pct));
                        if (pct < 100) setTimeout(step, 55);
                        else resolve(true);
                    };
                    step();
                };
                reader.onerror = () => resolve(false);
                reader.readAsDataURL(file);
                setTimeout(() => { if (!realDone) setProgress(45); }, 180);
            }), { doneText: 'Uploaded' }).then((ok) => {
                if (ok) {
                    statusEl.innerHTML = `${M.createCheckmarkSvg({ size: 'sm', playing: true, label: 'Logbook Uploaded' })} <span>${escapeHtml(file.name)} verified</span>`;
                    statusEl.style.display = 'inline-flex';
                    statusEl.style.alignItems = 'center';
                    statusEl.style.gap = '6px';
                    toast.push({ title: 'Logbook uploaded', desc: `${file.name} queued for chassis decode.`, type: 'success' });
                }
            });
        });

        // Calculator reservation button
        document.getElementById('confirmReservationBtn')?.addEventListener('click', () => {
            const car = state.calcVehicle || state.cars[2];
            toast.push({ title: 'Part Reserved / Vehicle Held', desc: `Hold request opened for ${car.year} ${car.make} ${car.model}.`, type: 'success' });
            inquireAboutCar(`${car.year} ${car.make} ${car.model}`);
        });

        // Cart drawer submit order / request quote (#6 + #18)
        document.getElementById('submitOrderBtn')?.addEventListener('click', () => {
            if (!state.cart.length) {
                toast.push({ title: 'Cart is empty', desc: 'Add at least one part first.', type: 'warning' });
                return;
            }
            progressButtons.submitOrder.start(null, { doneText: 'Order Sent' }).then(() => {
                const total = state.cart.reduce((s, e) => {
                    const p = state.parts.find((x) => x.id === e.id);
                    return s + (p ? p.price * e.qty : 0);
                }, 0);
                const ordId = `ORD-${Math.floor(8830 + Math.random() * 160)}`;
                state.orders.unshift({
                    id: ordId,
                    customer: 'Showroom Web Order',
                    summary: `${state.cart.length} line item(s) · Parts Order`,
                    vehicle: `${state.calcVehicle.make} ${state.calcVehicle.model}`,
                    total,
                    status: 'Pending Dispatch',
                    date: 'Today',
                    highValue: total >= HIGH_VALUE_THRESHOLD,
                    team: [D.specialists[0], D.specialists[1]]
                });
                state.cart.forEach((entry) => {
                    const p = state.parts.find((x) => x.id === entry.id);
                    if (p) {
                        p.stockCount = Math.max(0, p.stockCount - entry.qty);
                        p.inStock = p.stockCount > 0;
                    }
                });
                state.cart = [];
                updateHeaderCounts();
                filterParts(false);
                renderYardOrders();
                showCartConfirmation('Order Submitted', `${ordId} (${formatPrice(total)}) is now queued at Westlands Parts Desk.`);
                toast.push({ title: 'Order submitted', desc: `${ordId} confirmed.`, type: 'success' });
            });
        });

        document.getElementById('requestQuoteDrawerBtn')?.addEventListener('click', () => {
            if (!state.cart.length) return;
            progressButtons.requestQuote.start(null, { doneText: 'Quote Sent' }).then(() => {
                const qtId = `QT-${Math.floor(415 + Math.random() * 90)}`;
                const total = state.cart.reduce((s, e) => {
                    const p = state.parts.find((x) => x.id === e.id);
                    return s + (p ? p.price * e.qty : 0);
                }, 0);
                state.quoteRequests.unshift({
                    id: qtId,
                    client: 'Web Quote Request',
                    items: `${state.cart.length} selected part line(s)`,
                    total,
                    status: 'Pending Review',
                    highValue: total >= HIGH_VALUE_THRESHOLD,
                    team: [D.specialists[1]]
                });
                renderQuoteRequests();
                showCartConfirmation('Quote Request Sent', `${qtId} assigned to our OEM Parts Advisor.`);
                toast.push({ title: 'Quote request sent', desc: `${qtId} logged in Yard Desk.`, type: 'success' });
            });
        });

        // Inquiry form (#6 + #18 replacing alert)
        document.getElementById('inquiryForm')?.addEventListener('submit', (e) => {
            e.preventDefault();
            progressButtons.inquiry.start(null, { doneText: 'Inquiry Sent' }).then(() => {
                const box = document.getElementById('inquiryConfirmBox');
                const host = document.getElementById('inquiryCheckHost');
                host.innerHTML = M.createCheckmarkSvg({ size: 'md', playing: true, label: 'Quote Request Sent' });
                box.classList.add('is-visible');
                toast.push({ title: 'Quote Request Sent', desc: 'Asante sana! Westlands desk will contact you shortly.', type: 'success' });
                e.target.reset();
                document.getElementById('carInterest').value = 'general';
            });
        });

        // Scroll AOS observer
        const observer = new IntersectionObserver((entries) => {
            entries.forEach((entry) => {
                if (entry.isIntersecting) entry.target.classList.add('aos-animate');
            });
        }, { threshold: 0.08, rootMargin: '0px 0px -30px 0px' });
        document.querySelectorAll('[data-aos]').forEach((el) => observer.observe(el));

        // Initial render
        populateCarInterestOptions();
        renderArrivalsCarousel();
        renderFeaturedPartsCarousel();
        filterCars(true);
        filterParts(true);
        renderBuildList();
        renderPickQueue();
        renderPriorityJobs();
        renderYardOrders();
        renderQuoteRequests();
        renderWishlistRows();
        renderArchivedInquiries();
        updateHeaderCounts();
        updateCalculatorOutputs();
        runVinLookup('JTDKBRFU9J3064821', { silent: true });
    });
})();
