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

    function defaultCustomization() {
        return {
            ambientLight: { name: 'Off', hex: '#64748b' },
            seatStyle: { name: 'Factory seats' },
            seatMaterial: { name: 'Factory material' },
            seatColor: { name: 'Factory colour', hex: '#1e293b' },
            screen: { name: 'Factory screen' },
            bodyKit: { name: 'Factory exterior' },
            wheels: { name: 'Factory wheels' },
            wrap: { name: 'Factory paint', hex: '#e2e8f0' }
        };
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
        wishlist: new Set(),
        cart: [],
        vehicleCart: null,
        customization: defaultCustomization(),
        customerDraft: { name: '', phone: '', email: '', notes: '' },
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
    let yardRevision = null;
    let yardSaveQueue = Promise.resolve();
    let pendingAttachmentPath = null;
    let wishlistTouched = false;
    let wishlistSyncWarningShown = false;
    let wishlistWriteQueue = Promise.resolve();
    let carPriceSlider = null;
    let carMileageSlider = null;
    let partPriceSlider = null;
    let depositSlider = null;
    let termSlider = null;


    function persistYardState() {
        if (!window.NyumbaStore.hasToken()) return Promise.resolve(false);
        const snapshot = {
            buildList: state.buildList,
            pickQueue: state.pickQueue,
            priorityJobs: state.priorityJobs,
            archivedInquiries: state.archivedInquiries
        };
        yardSaveQueue = yardSaveQueue.then(async () => {
            const result = await window.NyumbaStore.saveYardState(snapshot, yardRevision);
            yardRevision = result.revision;
            return true;
        });
        return yardSaveQueue;
    }

    function reportYardSaveError(error) {
        toast.push({ title: 'Could not save yard changes', desc: error.message, type: 'danger' });
    }

    function persistWishlist() {
        const items = [...state.wishlist];
        try { localStorage.setItem('project-car-yard-shortlist', JSON.stringify(items)); } catch (_) {}
        wishlistWriteQueue = wishlistWriteQueue.catch(() => {}).then(() => window.NyumbaStore.saveShortlist(items));
        return wishlistWriteQueue.catch((error) => {
            if (!wishlistSyncWarningShown) {
                wishlistSyncWarningShown = true;
                toast.push({ title: 'Shortlist saved on this device', desc: `Shared sync is unavailable: ${error.message}`, type: 'warning' });
            }
            return false;
        });
    }

    function restoreWishlist() {
        let localItems = [];
        try {
            const parsed = JSON.parse(localStorage.getItem('project-car-yard-shortlist') || '[]');
            if (Array.isArray(parsed)) localItems = [...new Set(parsed.filter((item) => typeof item === 'string' && item.length <= 80))];
        } catch (_) {}
        window.NyumbaStore.loadShortlist().then((savedItems) => {
            if (wishlistTouched) return persistWishlist();
            state.wishlist = new Set(savedItems.length ? savedItems : localItems);
            if (!savedItems.length && localItems.length) persistWishlist();
        }).catch((error) => {
            if (!wishlistTouched) state.wishlist = new Set(localItems);
            if (!wishlistSyncWarningShown) {
                wishlistSyncWarningShown = true;
                toast.push({ title: 'Shortlist sync unavailable', desc: `Saved items stay in this browser: ${error.message}`, type: 'warning' });
            }
        }).finally(() => {
            filterCars(true);
            filterParts(true);
            renderWishlistRows();
            updateHeaderCounts();
        });
    }

    /* ------------------------------------------------------------------------
       Counters & Live Stock Odometer Sync
       ------------------------------------------------------------------------ */
    function updateHeaderCounts() {
        const cartQty = state.cart.reduce((sum, item) => sum + item.qty, 0) + (state.vehicleCart ? 1 : 0);
        M.renderOdometer(document.getElementById('cartCount'), String(cartQty));
        M.renderOdometer(document.getElementById('wishlistCount'), String(state.wishlist.size));
        const liveUnits = state.parts.reduce((s, p) => s + p.stockCount, 0);
        const statStock = document.getElementById('statPartsInStock');
        if (statStock) M.renderOdometer(statStock, String(liveUnits));
    }

    function updateCartTotalOdo() {
        const total = state.cart.reduce((sum, entry) => {
            const p = state.parts.find((x) => x.id === entry.id);
            return sum + (p && !p.quoteOnly ? p.price * entry.qty : 0);
        }, 0);
        const el = document.getElementById('cartTotalOdo');
        if (el) {
            const needsQuote = !!(state.vehicleCart && state.vehicleCart.priceOnRequest) ||
                state.cart.some((entry) => {
                    const part = state.parts.find((item) => item.id === entry.id);
                    return part && part.quoteOnly;
                });
            M.renderOdometer(el, `${formatPrice(total)}${needsQuote ? ' · final quote required' : ''}`);
        }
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
        const url = new URL('spec-sheet.html', window.location.href);
        url.searchParams.set('title', String(title || 'Parts request').slice(0, 120));
        url.searchParams.set('reference', String(code || 'Pending').slice(0, 80));
        const link = url.href;
        const copy = navigator.clipboard?.writeText(link);
        if (copy) {
            copy.then(() => toast.push({ title: 'Share link copied', desc: 'The link opens a public request reference sheet.', type: 'success' }))
                .catch(() => toast.push({ title: 'Share link ready', desc: link, type: 'info', duration: 10000 }));
        } else {
            toast.push({ title: 'Share link ready', desc: link, type: 'info', duration: 10000 });
        }
        if (navigator.share) navigator.share({ title: `${title} | Project Car Yard`, url: link }).catch(() => {});
    }

    function downloadInvoice(title, refCode, amount) {
        const safeText = (value) => String(value ?? '').normalize('NFKD').replace(/[^\x20-\x7E]/g, '').slice(0, 100);
        const pdfText = (value) => safeText(value).replace(/[\\()]/g, '\\$&');
        const amountText = Number(amount) > 0 ? formatPrice(amount) : 'Price on request';
        const lines = [
            'PROJECT CAR YARD',
            'PRO FORMA REQUEST SUMMARY',
            `Reference: ${safeText(refCode || 'Pending')}`,
            `Item: ${safeText(title || 'Vehicle or part request')}`,
            `Estimated amount: ${safeText(amountText)}`,
            `Prepared: ${new Date().toLocaleDateString('en-KE')}`,
            '',
            'This document is a request summary, not a tax invoice or payment receipt.',
            'Supplier, VIN fitment, final price, and availability must be confirmed.'
        ];
        const commands = ['BT', '/F1 11 Tf', '50 790 Td'];
        lines.forEach((line, index) => {
            if (index) commands.push('0 -20 Td');
            commands.push(`(${pdfText(line)}) Tj`);
        });
        commands.push('ET');
        const stream = commands.join('\n');
        const objects = [
            '<< /Type /Catalog /Pages 2 0 R >>',
            '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
            '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
            '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
            `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`
        ];
        let pdf = '%PDF-1.4\n';
        const offsets = [0];
        objects.forEach((object, index) => {
            offsets.push(pdf.length);
            pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
        });
        const xrefOffset = pdf.length;
        pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
        offsets.slice(1).forEach((offset) => { pdf += `${String(offset).padStart(10, '0')} 00000 n \n`; });
        pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;
        const blobUrl = URL.createObjectURL(new Blob([pdf], { type: 'application/pdf' }));
        const link = document.createElement('a');
        link.href = blobUrl;
        link.download = `project-car-yard-${safeText(refCode || 'request').replace(/[^a-z0-9-]/gi, '-').toLowerCase()}.pdf`;
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
        toast.push({ title: 'Request summary downloaded', desc: 'This is a pro forma summary, not a receipt or confirmed quote.', type: 'success' });
    }

    function compareItem(title, meta) {
        toast.push({
            title: 'Added to compare sheet',
            desc: `${title} · ${meta}`,
            type: 'info'
        });
    }

    /* ------------------------------------------------------------------------
       #19 Carousel Depth: Featured Vehicle Models & Parts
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
                        <span class="car-badge ${car.inStock ? '' : 'car-badge--transit'}" style="position:absolute;top:12px;left:12px;">${escapeHtml(car.availabilityLabel || (car.inStock ? car.grade : 'IN TRANSIT'))}</span>
                    </div>
                    <div class="showcase-card-body">
                        <div class="showcase-card-title">${escapeHtml(car.year + ' ' + car.make + ' ' + car.model)}</div>
                        <div class="showcase-card-meta">
                            <span class="tabular-nums">${escapeHtml(car.mileage)} · ${escapeHtml(car.transmission)}</span>
                            <span class="showcase-price tabular-nums">${car.priceOnRequest ? 'Price on request' : formatPrice(car.price)}</span>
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
                            <span class="part-oem">${escapeHtml(part.quoteOnly ? 'VIN match required' : part.oem)}</span>
                            <span class="tag-chip">${escapeHtml(part.oemType)}</span>
                        </div>
                        <div class="showcase-card-title">${escapeHtml(part.name)}</div>
                        <div class="showcase-card-meta">
                            <span>${escapeHtml(part.category)}</span>
                            <span class="showcase-price tabular-nums">${part.quoteOnly ? 'Quote after VIN check' : formatPrice(part.price)}</span>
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
                opt.textContent = `${label} (${car.priceOnRequest ? 'price on request' : formatPrice(car.price)})`;
                select.appendChild(opt);
            }
        });
    }

    function populatePartVehicleOptions() {
        const select = document.getElementById('partVehicleFilter');
        if (!select) return;
        select.innerHTML = '<option value="all">All Vehicles</option>';
        const labels = Array.from(new Set(state.cars.map((car) => `${car.make} ${car.model}`)));
        labels.forEach((label) => {
            const option = document.createElement('option');
            option.value = label;
            option.textContent = label;
            select.appendChild(option);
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
                        <span class="car-badge ${car.inStock ? '' : 'car-badge--transit'}">${escapeHtml(car.availabilityLabel || (car.inStock ? car.condition.toUpperCase() + ' · ' + car.grade : 'IN TRANSIT'))}</span>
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
                        <span class="tag-chip">${escapeHtml(car.availabilityLabel || (car.inStock ? 'Ready in Yard' : 'Availability on request'))}</span>
                    </div>
                    <div class="car-card-actions">
                        <button type="button" class="btn-inquire" data-open-car="${car.id}"><i class="fas fa-eye"></i><span>View Specs</span></button>
                        <button type="button" class="btn btn-primary btn-sm" data-customize-car="${car.id}">
                            <i class="fas fa-wand-magic-sparkles"></i><span>Customize &amp; Add to Cart</span>
                        </button>
                    </div>
                </div>`;

            carsGrid.appendChild(card);

            M.renderOdometer(card.querySelector('[data-odo-price]'), car.priceOnRequest ? 'Price on request' : formatPrice(car.price));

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
            card.querySelector('[data-customize-car]')?.addEventListener('click', () => addCarToCart(car.id));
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
            if (car.price > 0 && priceBracket === '0-600000' && car.price >= 600000) return false;
            if (car.price > 0 && priceBracket === '600000-900000' && (car.price < 600000 || car.price > 900000)) return false;
            if (car.price > 0 && priceBracket === '900000-1300000' && (car.price < 900000 || car.price > 1300000)) return false;
            if (car.price > 0 && priceBracket === '1300000+' && car.price <= 1300000) return false;
            if (yearVal === '2021-2024' && (car.year < 2021 || car.year > 2024)) return false;
            if (yearVal === '2025-2026' && (car.year < 2025 || car.year > 2026)) return false;
            if (yearVal === '2018-2020' && (car.year < 2018 || car.year > 2020)) return false;
            if (yearVal === '2015-2017' && (car.year < 2015 || car.year > 2017)) return false;
            if (yearVal === '2012-2014' && (car.year < 2012 || car.year > 2014)) return false;
            if (inStockOnly && !car.inStock) return false;
            if (warrantyOnly && !car.warranty) return false;
            if (refubOnly && car.condition !== 'Refurbished') return false;
            if (car.price > 0 && car.price > maxPrice) return false;
            if (car.mileageNum > maxMileage) return false;
            return true;
        });

        if (sortVal === 'price-asc' || sortVal === 'price-desc') {
            filtered.sort((a, b) => {
                if (!!a.priceOnRequest !== !!b.priceOnRequest) return a.priceOnRequest ? 1 : -1;
                return sortVal === 'price-asc' ? a.price - b.price : b.price - a.price;
            });
        }
        else if (sortVal === 'mileage-asc') filtered.sort((a, b) => a.mileageNum - b.mileageNum);

        displayCars(filtered, withSkeleton);
    }

    function inquireAboutCar(carName) {
        const finderInput = document.getElementById('finderVehicleInput');
        if (finderInput) finderInput.value = carName;
        document.getElementById('contact')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        setTimeout(() => finderInput?.focus(), 550);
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
            const stockClass = !part.quoteOnly && part.stockCount === 0 ? 'stock-pill--out' : part.stockCount <= 4 ? 'stock-pill--low' : '';
            const stockLabel = part.quoteOnly ? 'VIN quote' : part.stockCount === 0 ? 'Out of Stock' : `${part.stockCount} in stock`;

            const card = document.createElement('article');
            card.className = 'part-card';
            card.innerHTML = `
                <div class="part-visual">
                    ${D.partSchematicSvg(part.schema, '#6366f1')}
                    <div class="car-card-topbar">
                        <span class="car-badge">${escapeHtml(part.make || part.oemType)} · Genuine OEM</span>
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
                        <span>OEM source requested</span>
                        ${M.renderAvatarFanOut(part.suppliers, { small: true, label: 'Supplier brands' })}
                    </div>
                    <div class="part-footer">
                        <div class="part-price" data-part-price></div>
                        <button type="button" class="btn btn-primary btn-sm" data-order-part="${part.id}" data-motion="magnetic" data-mag-strength="0.2" data-mag-inner="0.14" ${part.stockCount === 0 && !part.quoteOnly ? 'disabled' : ''}>
                            <span class="m-magnetic-inner">
                                <i class="fas fa-cart-plus"></i>
                                <span>${part.quoteOnly ? 'Add to Quote' : part.stockCount === 0 ? 'Restocking' : 'Order Part'}</span>
                            </span>
                        </button>
                    </div>
                </div>`;

            grid.appendChild(card);

            M.renderOdometer(card.querySelector('[data-part-price]'), part.quoteOnly ? 'Quote after VIN check' : formatPrice(part.price));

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
        persistYardState().catch(reportYardSaveError);
        toast.push({ title: 'Added to Saved Build', desc: `${part.name} queued for installation.`, type: 'success' });
    }

    /* ------------------------------------------------------------------------
       Wishlist / Liquid Heart (#10)
       ------------------------------------------------------------------------ */
    function toggleWishlist(key, label, btnEl) {
        wishlistTouched = true;
        const adding = !state.wishlist.has(key);
        if (adding) state.wishlist.add(key);
        else state.wishlist.delete(key);

        M.setHeartState(btnEl, adding, true);
        updateHeaderCounts();
        renderWishlistRows();
        persistWishlist();

        toast.push({
            title: adding ? 'Saved to shortlist' : 'Removed from shortlist',
            desc: label,
            type: adding ? 'success' : 'info'
        });
    }

    /* ------------------------------------------------------------------------
       Quote / Cart Drawer (#2, #6, #12, #18, #20)
       ------------------------------------------------------------------------ */
    function customizationOptionsFor(car) {
        const makeKits = {
            Toyota: ['TRD-style aero package', 'Modellista-style body kit', 'Locally fitted lip & spoiler set'],
            Nissan: ['NISMO-style aero package', 'Locally fitted lip & spoiler set'],
            Honda: ['Modulo-style aero package', 'Locally fitted lip & spoiler set'],
            Mazda: ['Mazda accessory-style aero', 'Locally fitted lip & spoiler set'],
            Subaru: ['STI-style aero package', 'Locally fitted lip & spoiler set'],
            Lexus: ['F SPORT-style exterior package', 'Locally fitted lip & spoiler set'],
            'Mercedes-Benz': ['AMG-style exterior package', 'Locally fitted lip & spoiler set'],
            Audi: ['S line-style exterior package', 'Locally fitted lip & spoiler set'],
            BMW: ['M Sport-style aero package', 'Locally fitted lip & spoiler set'],
            'Land Rover': ['Black exterior styling pack', 'Locally fitted running boards & trim'],
            Volkswagen: ['R-Line-style exterior package', 'Locally fitted lip & spoiler set']
        };
        const kits = makeKits[car.make] || ['Model-specific local body kit'];
        return {
            ambientLight: [
                { name: 'Off', hex: '#64748b' },
                { name: 'Ice blue', hex: '#38bdf8' },
                { name: 'Violet', hex: '#8b5cf6' },
                { name: 'Warm amber', hex: '#f59e0b' },
                { name: 'Red', hex: '#ef4444' }
            ],
            seatStyle: [{ name: 'Factory seats' }, { name: 'Sport bucket seats' }],
            seatMaterial: [{ name: 'Factory material' }, { name: 'Leather' }, { name: 'Fabric' }, { name: 'Alcantara / suede' }],
            seatColor: [
                { name: 'Black', hex: '#1e293b' },
                { name: 'Saddle tan', hex: '#9a5b32' },
                { name: 'Cream', hex: '#e7dcc8' },
                { name: 'Burgundy', hex: '#7f1d3f' },
                { name: 'Grey', hex: '#64748b' }
            ],
            screen: [{ name: 'Factory screen' }, { name: '10-inch infotainment upgrade' }, { name: '12-inch infotainment upgrade' }],
            bodyKit: [{ name: 'Factory exterior' }].concat(kits.map((name) => ({ name }))),
            wheels: [{ name: 'Factory wheels' }, { name: '18-inch sport alloys' }, { name: '20-inch sport alloys' }],
            wrap: [
                { name: 'Factory paint', hex: '#e2e8f0' },
                { name: 'Satin black wrap', hex: '#171717' },
                { name: 'Deep blue wrap', hex: '#1e3a8a' },
                { name: 'Pearl white wrap', hex: '#f8fafc' },
                { name: 'British racing green wrap', hex: '#14532d' }
            ]
        };
    }

    function customizationGroup(key, title, options, selected, swatches = false) {
        const className = swatches ? 'custom-swatch-btn' : 'custom-opt-btn';
        const hostClass = swatches ? 'custom-swatch-row' : 'custom-option-grid';
        return `<div>
            <div class="custom-group-title">${escapeHtml(title)} <span class="custom-opt-sub">Local availability &amp; fitment quoted</span></div>
            <div class="${hostClass}">
                ${options.map((option) => {
                    const active = selected && selected.name === option.name;
                    return `<button type="button" class="${className}${active ? ' is-selected' : ''}" data-custom-key="${key}" data-custom-name="${escapeHtml(option.name)}" data-custom-hex="${option.hex || ''}" aria-pressed="${active ? 'true' : 'false'}">
                        ${swatches ? `<span class="custom-swatch-circle" style="background:${escapeHtml(option.hex || '#64748b')};"></span>` : ''}
                        <span>${escapeHtml(option.name)}</span>
                        ${swatches ? '' : '<span class="custom-opt-price">Quote after fitment</span>'}
                    </button>`;
                }).join('')}
            </div>
        </div>`;
    }

    function renderCustomizationStudio(car) {
        const options = customizationOptionsFor(car);
        const selected = state.customization;
        const wrapColor = selected.wrap.hex || '#e2e8f0';
        const ambientColor = selected.ambientLight.hex || '#64748b';
        return `<section class="custom-section" id="cartCustomizationSection" aria-labelledby="cartCustomizationTitle">
            <div class="section-badge">CUSTOMIZATION</div>
            <h4 id="cartCustomizationTitle" class="section-title" style="font-size:1.35rem;margin:6px 0;">Build your ${escapeHtml(car.year + ' ' + car.make + ' ' + car.model)}</h4>
            <p class="section-subtitle" style="font-size:0.82rem;margin-bottom:16px;">Configure interior and exterior options before sending your purchase request. Fitment, local supply, and final prices are confirmed by the team.</p>
            <div class="custom-studio-grid">
                <div class="custom-stage">
                    <div class="custom-stage-header"><strong>Build preview</strong><span class="desk-hint">${escapeHtml(car.modelCode || car.model)} · Reference image</span></div>
                    <div class="custom-preview-viewport" style="--wrap-tint:${escapeHtml(wrapColor)};--wrap-opacity:${selected.wrap.name === 'Factory paint' ? '0' : '0.22'};--ambient-color:${escapeHtml(ambientColor)};--ambient-glow:${escapeHtml(ambientColor)};">
                        <img id="customPreviewImage" src="${car.image}" alt="${escapeHtml(car.year + ' ' + car.make + ' ' + car.model + ' exterior reference')}" onerror="this.style.display='none';">
                        <div class="custom-wrap-tint"></div><div class="custom-ambient-overlay"></div><div class="custom-ambient-strip"></div>
                        <div class="custom-hud-bar">
                            <span class="custom-hud-chip"><span class="custom-hud-dot" style="background:${escapeHtml(wrapColor)}"></span>${escapeHtml(selected.wrap.name)}</span>
                            <span class="custom-hud-chip">${escapeHtml(selected.bodyKit.name)}</span>
                        </div>
                    </div>
                    <div class="custom-stage-thumbs">
                        <button type="button" class="custom-thumb-card" data-custom-view="images/custom_interior_cockpit_1797942171299.jpg" data-view-label="Interior style reference">
                            <img src="images/custom_interior_cockpit_1797942171299.jpg" alt="Interior customization style reference"><span class="custom-thumb-label">Interior reference</span>
                        </button>
                        <button type="button" class="custom-thumb-card" data-custom-view="images/custom_bucket_seats_1797942181457.jpg" data-view-label="Bucket seat style reference">
                            <img src="images/custom_bucket_seats_1797942181457.jpg" alt="Bucket seat style reference"><span class="custom-thumb-label">Seat reference</span>
                        </button>
                        <button type="button" class="custom-thumb-card" data-custom-view="images/custom_exterior_bodykit_1797942192213.jpg" data-view-label="Body kit style reference">
                            <img src="images/custom_exterior_bodykit_1797942192213.jpg" alt="Exterior body kit style reference"><span class="custom-thumb-label">Body kit reference</span>
                        </button>
                    </div>
                    <p class="desk-hint" style="padding:0 16px 14px;">Reference photos illustrate style only; final parts and fitment are confirmed for this exact vehicle.</p>
                </div>
                <div class="custom-controls-panel">
                    <div class="custom-group-title">Interior</div>
                    ${customizationGroup('ambientLight', 'Ambient lighting', options.ambientLight, selected.ambientLight, true)}
                    ${customizationGroup('seatStyle', 'Seat style', options.seatStyle, selected.seatStyle)}
                    ${customizationGroup('seatMaterial', 'Seat material', options.seatMaterial, selected.seatMaterial)}
                    ${customizationGroup('seatColor', 'Seat colour', options.seatColor, selected.seatColor, true)}
                    ${customizationGroup('screen', 'Infotainment screen', options.screen, selected.screen)}
                    <div class="custom-group-title">Exterior · NFS-inspired street styling</div>
                    ${customizationGroup('bodyKit', `${car.make}-specific body kit`, options.bodyKit, selected.bodyKit)}
                    ${customizationGroup('wheels', 'Wheels', options.wheels, selected.wheels)}
                    ${customizationGroup('wrap', 'Paint / wrap colour', options.wrap, selected.wrap, true)}
                    <div class="custom-price-box">
                        <div class="custom-price-line"><span>Vehicle</span><strong>${car.priceOnRequest ? 'Price on request' : formatPrice(car.price)}</strong></div>
                        <div class="custom-price-line"><span>Selected upgrades</span><strong>Priced after fitment &amp; local availability check</strong></div>
                        <div class="custom-price-line custom-price-line--total"><span>Final purchase quote</span><strong>Confirmed by the team</strong></div>
                    </div>
                </div>
            </div>
        </section>`;
    }

    function addCarToCart(carId) {
        const car = state.cars.find((item) => item.id === Number(carId));
        if (!car) return;
        state.vehicleCart = car;
        state.customization = defaultCustomization();
        renderCartDrawer();
        openDrawer('cartDrawer');
        toast.push({ title: 'Vehicle added to cart', desc: `${car.year} ${car.make} ${car.model} · Customize before requesting a quote.`, type: 'success' });
    }

    function addToCart(partId) {
        const part = state.parts.find((p) => p.id === partId);
        if (!part || (!part.quoteOnly && part.stockCount <= 0)) return;

        const existing = state.cart.find((c) => c.id === partId);
        if (existing) {
            if (!part.quoteOnly && existing.qty >= part.stockCount) {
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
            type: part.quoteOnly ? 'info' : part.stockCount <= 4 ? 'warning' : 'success'
        });

        if (!part.quoteOnly && part.stockCount <= 4) {
            toast.push({
                title: 'Low stock warning',
                desc: `Only ${part.stockCount} listed in demo stock.`,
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
        if (!body || !foot) return;

        const hasItems = state.cart.length > 0 || !!state.vehicleCart;
        foot.style.display = 'flex';
        body.innerHTML = '';
        if (!hasItems) {
            body.innerHTML = `<div class="desk-empty">Your cart is empty. Add a vehicle or request a genuine OEM part quote from the catalog.</div>`;
        }

        if (state.vehicleCart) {
            const car = state.vehicleCart;
            const vehicleRow = document.createElement('div');
            vehicleRow.className = 'cart-item';
            vehicleRow.innerHTML = `
                <div class="cart-item-info">
                    <div class="cart-item-title">${escapeHtml(car.year + ' ' + car.make + ' ' + car.model)}</div>
                    <div class="cart-item-sub">${escapeHtml(car.modelCode || car.stockCode)} · ${car.priceOnRequest ? 'Price and availability to be confirmed' : formatPrice(car.price)}</div>
                </div>
                <button type="button" class="icon-btn" data-remove-car aria-label="Remove vehicle from cart"><i class="fas fa-trash-alt"></i></button>`;
            body.appendChild(vehicleRow);
            vehicleRow.querySelector('[data-remove-car]').addEventListener('click', () => {
                const removedCar = state.vehicleCart;
                const removedCustomization = Object.assign({}, state.customization);
                M.collapseAndRemove(vehicleRow, {
                    focusFallback: document.getElementById('cartNavBtn'),
                    onDone: () => {
                        state.vehicleCart = null;
                        state.customization = defaultCustomization();
                        updateHeaderCounts();
                        updateCartTotalOdo();
                        renderCartDrawer();
                        toast.push({
                            title: 'Vehicle removed from cart',
                            desc: `${removedCar.year} ${removedCar.make} ${removedCar.model}`,
                            type: 'info',
                            onUndo: () => {
                                state.vehicleCart = removedCar;
                                state.customization = removedCustomization;
                                updateHeaderCounts();
                                renderCartDrawer();
                            }
                        });
                    }
                });
            });
            body.insertAdjacentHTML('beforeend', renderCustomizationStudio(car));
        }

        state.cart.forEach((entry) => {
            const part = state.parts.find((item) => item.id === entry.id);
            if (!part) return;
            const row = document.createElement('div');
            row.className = 'cart-item';
            row.dataset.cartId = part.id;
            row.innerHTML = `
                <div class="cart-item-info">
                    <div class="cart-item-title">${escapeHtml(part.name)}</div>
                    <div class="cart-item-sub">${escapeHtml(part.make)} · ${escapeHtml(part.oem)} · ${part.quoteOnly ? 'Exact part number and price pending VIN check' : formatPrice(part.price * entry.qty)}</div>
                </div>
                <div class="qty-stepper" role="group" aria-label="Quantity for ${escapeHtml(part.name)}">
                    <button type="button" data-dec aria-label="Decrease quantity">−</button>
                    <span>${entry.qty}</span>
                    <button type="button" data-inc aria-label="Increase quantity">+</button>
                </div>
                <button type="button" class="icon-btn" data-remove-part aria-label="Remove ${escapeHtml(part.name)}"><i class="fas fa-trash-alt"></i></button>`;
            body.appendChild(row);
            row.querySelector('[data-dec]').addEventListener('click', () => {
                if (entry.qty > 1) {
                    entry.qty -= 1;
                    renderCartDrawer();
                    updateHeaderCounts();
                }
            });
            row.querySelector('[data-inc]').addEventListener('click', () => {
                if (part.quoteOnly || entry.qty < part.stockCount) {
                    entry.qty += 1;
                    renderCartDrawer();
                    updateHeaderCounts();
                } else {
                    toast.push({ title: 'Stock limit reached', desc: `${part.stockCount} units available.`, type: 'warning' });
                }
            });
            row.querySelector('[data-remove-part]').addEventListener('click', () => {
                removeCartItemReversible(row, entry, part);
            });
        });

        if (hasItems) {
            body.insertAdjacentHTML('beforeend', `<form class="checkout-fields" id="checkoutForm">
                <strong>Customer details</strong>
                <input id="checkoutName" name="name" type="text" placeholder="Full name" autocomplete="name" required value="${escapeHtml(state.customerDraft.name)}">
                <input id="checkoutPhone" name="phone" type="tel" placeholder="Phone number" autocomplete="tel" required value="${escapeHtml(state.customerDraft.phone)}">
                <input id="checkoutEmail" name="email" type="email" placeholder="Email (optional)" autocomplete="email" value="${escapeHtml(state.customerDraft.email)}">
                <textarea id="checkoutNotes" name="notes" placeholder="Notes or preferred specifications" rows="3">${escapeHtml(state.customerDraft.notes)}</textarea>
                <p class="desk-hint">Submitting creates a request for the team to confirm genuine part fitment, price, local supply, and delivery. It is not a payment or confirmed purchase.</p>
            </form>`);
            body.querySelectorAll('#checkoutForm input, #checkoutForm textarea').forEach((input) => {
                input.addEventListener('input', () => {
                    state.customerDraft = {
                        name: body.querySelector('#checkoutName').value,
                        phone: body.querySelector('#checkoutPhone').value,
                        email: body.querySelector('#checkoutEmail').value,
                        notes: body.querySelector('#checkoutNotes').value
                    };
                });
            });

            body.querySelectorAll('[data-custom-key]').forEach((button) => {
                button.addEventListener('click', () => {
                    const value = { name: button.dataset.customName };
                    if (button.dataset.customHex) value.hex = button.dataset.customHex;
                    state.customization[button.dataset.customKey] = value;
                    renderCartDrawer();
                });
            });
            body.querySelectorAll('[data-custom-view]').forEach((button) => {
                button.addEventListener('click', () => {
                    const image = body.querySelector('#customPreviewImage');
                    image.src = button.dataset.customView;
                    image.alt = button.dataset.viewLabel;
                });
            });
        }

        const submitButton = document.getElementById('submitOrderBtn');
        const quoteButton = document.getElementById('requestQuoteDrawerBtn');
        if (submitButton) submitButton.disabled = !hasItems;
        if (quoteButton) quoteButton.disabled = !hasItems;
        updateCartTotalOdo();
    }

    function removeCartItemReversible(row, entry, part) {
        const snapshot = { id: entry.id, qty: entry.qty };
        const index = state.cart.findIndex((item) => item.id === entry.id);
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
                        const existing = state.cart.find((item) => item.id === snapshot.id);
                        if (existing) existing.qty += snapshot.qty;
                        else state.cart.splice(Math.min(index, state.cart.length), 0, snapshot);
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
                    <strong>${escapeHtml(car.stockCode)}</strong> · VIN <code>${escapeHtml(car.vin || 'confirmed after vehicle selection')}</code><br>${escapeHtml(car.description)}<br>Price: <strong>${car.priceOnRequest ? 'On request' : formatPrice(car.price)}</strong> · Mileage: ${escapeHtml(car.mileage)}.
                </div>`;
            footHtml = `<button type="button" class="btn btn-primary btn-full" id="drawerReserveCarBtn" data-motion="magnetic" data-mag-strength="0.2" data-mag-inner="0.12">
                <span class="m-magnetic-inner"><i class="fas fa-wand-magic-sparkles"></i><span>Customize &amp; Add to Cart</span></span>
            </button>`;
            body.innerHTML = html;
            foot.innerHTML = footHtml;

            const panes = {
                overview: `<strong>${escapeHtml(car.stockCode)}</strong> · VIN <code>${escapeHtml(car.vin || 'confirmed after vehicle selection')}</code><br>${escapeHtml(car.description)}<br>Price: <strong>${car.priceOnRequest ? 'On request' : formatPrice(car.price)}</strong> · Mileage: ${escapeHtml(car.mileage)}.`,
                fitment: `Genuine ${escapeHtml(car.make)} OEM part numbers and fitment are confirmed against the vehicle VIN before quotation.`,
                warranty: car.warranty ? 'Includes 12-month powertrain inspection warranty covering engine block, gearbox, and hybrid/cooling seals.' : 'Standard pre-delivery yard inspection certificate included.',
                delivery: 'Collection, delivery timing, and availability are confirmed after a specific vehicle is selected.'
            };
            const detailTabsApi = M.initPillTabs(body.querySelector('#detailTabs'), (val) => {
                body.querySelector('#detailTabContent').innerHTML = panes[val] || panes.overview;
            });
            const detailGalApi = M.initCarouselDepth(body.querySelector('#detailGalleryCarousel'), { slideWidth: 280 });
            setTimeout(() => { detailTabsApi?.refresh(); detailGalApi?.refresh(); }, 80);
            M.initMagneticButtons(foot);
            M.initMagneticButtons(foot);
            foot.querySelector('#drawerReserveCarBtn')?.addEventListener('click', () => {
                if (car.price > 0) selectCarForCalculator(car);
                addCarToCart(car.id);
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
            footHtml = `<button type="button" class="btn btn-primary btn-full" id="drawerAddPartBtn" data-motion="magnetic" data-mag-strength="0.2" data-mag-inner="0.12"><span class="m-magnetic-inner"><i class="fas fa-cart-plus"></i><span>${part.quoteOnly ? 'Add genuine OEM quote request' : 'Order Part · ' + formatPrice(part.price)}</span></span></button>`;
            body.innerHTML = html;
            foot.innerHTML = footHtml;

            const panes = {
                overview: `${escapeHtml(part.description)}<br><strong>Reference code:</strong> ${escapeHtml(part.oem)} · <strong>Availability:</strong> confirm with supplier`,
                fitment: 'Exact fitment is not verified in this demo catalog. Confirm against the VIN and supplier catalogue.',
                warranty: 'Warranty terms must be confirmed with the supplier before an order is accepted.',
                delivery: 'Delivery timing and local availability are confirmed when staff provide a quote.'
            };
            const detailTabsApi = M.initPillTabs(body.querySelector('#detailTabs'), (val) => {
                body.querySelector('#detailTabContent').innerHTML = panes[val] || panes.overview;
            });
            const detailGalApi = M.initCarouselDepth(body.querySelector('#detailGalleryCarousel'), { slideWidth: 280 });
            setTimeout(() => { detailTabsApi?.refresh(); detailGalApi?.refresh(); }, 80);
            M.initMagneticButtons(foot);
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
                    <span class="desk-hint">Staff assignment pending review</span>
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
    function runVinLookup(rawVin) {
        const vin = String(rawVin || '').trim().toUpperCase();
        const statusHeader = document.getElementById('fitmentStatusHeader');
        const statusIcon = document.getElementById('fitmentStatusIcon');
        const statusTitle = document.getElementById('fitmentStatusTitle');
        const decodedEl = document.getElementById('fitmentDecodedCode');
        const resultsGrid = document.getElementById('fitmentResultsGrid');
        const nameInput = document.getElementById('vinRequestName');
        const phoneInput = document.getElementById('vinRequestPhone');
        const vinInput = document.getElementById('vinInput');
        if (!/^[A-HJ-NPR-Z0-9]{17}$/.test(vin)) {
            vinInput.setCustomValidity('Enter a valid 17-character VIN or chassis number.');
            vinInput.reportValidity();
            vinInput.setCustomValidity('');
            return;
        }
        if (!nameInput.reportValidity() || !phoneInput.reportValidity()) return;

        statusHeader.classList.remove('is-verified');
        statusIcon.innerHTML = '<i class="fas fa-spinner fa-spin"></i>';
        statusTitle.textContent = 'Checking VIN catalog...';
        decodedEl.textContent = vin;
        let lookup = null;
        let lookupError = '';
        let saveError = '';
        let savedRequest = null;
        progressButtons.fitment?.start(async (setProgress) => {
            setProgress(8);
            try {
                const response = await fetch('/api/fitment', { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({vin}) });
                const body = await response.json();
                if (!response.ok) throw new Error(body.error || 'Live VIN lookup unavailable.');
                lookup = body;
            } catch (error) { lookupError = error.message; }
            setProgress(55);
            try { savedRequest = await window.NyumbaStore.addRequest({
                type:'vin-upload', customerName:nameInput.value.trim(), phone:phoneInput.value.trim(), vin,
                attachmentPath:pendingAttachmentPath || '',
                notes:lookup ? `Live catalog match: ${String(lookup.matchSummary||'VIN decoded').slice(0,300)}. Please confirm exact supplier part numbers, pricing, and local availability.` : `Live catalog lookup unavailable (${lookupError}). Please confirm exact OEM fitment, pricing, and local availability manually.`
            }); } catch (error) { saveError = error.message; return false; }
            pendingAttachmentPath = null;
            setProgress(100);
            return true;
        }, { doneText:'Request Saved' }).then((ok) => {
            if (!ok || !savedRequest) { if (saveError) { statusTitle.textContent='Could not save request'; resultsGrid.textContent=saveError; toast.push({title:'Could not save VIN request',desc:saveError,type:'danger'}); } return; }
            const parts = Array.isArray(lookup?.parts) ? lookup.parts : [];
            const supplierConfirmed = lookup?.source === 'supplier' && lookup.fitmentConfirmed === true && parts.length > 0;
            statusHeader.classList.toggle('is-verified', supplierConfirmed);
            statusIcon.innerHTML = supplierConfirmed ? '<i class="fas fa-circle-check" style="color:var(--accent-green);"></i>' : '<i class="fas fa-circle-question" style="color:var(--accent-amber);"></i>';
            statusTitle.textContent = supplierConfirmed ? 'Supplier catalogue confirmed a fitment' : lookup ? 'VIN decoded; part fitment still needs review' : 'Request queued for staff review';
            decodedEl.textContent = `${savedRequest.id} · ${lookup?.vehicle || vin} · ${supplierConfirmed ? 'supplier response received' : 'fitment not confirmed'}`;
            resultsGrid.innerHTML = '';
            if (parts.length) {
                parts.forEach((part) => {
                    const row = document.createElement('div');
                    row.className = 'fitment-row';
                    const title = String(part.name || part.description || 'Catalog part');
                    const code = String(part.oem || part.partNumber || part.number || '');
                    row.innerHTML = `<div class="fitment-row-icon"><i class="fas fa-gears"></i></div><div class="fitment-row-info"><div class="fitment-row-name">${escapeHtml(title)}</div><div class="fitment-row-sub">${escapeHtml(code)} · ${supplierConfirmed ? 'Supplier result' : 'Supplier confirmation required'}</div></div><span class="desk-badge desk-badge--amber">${supplierConfirmed ? 'Supplier fitment' : 'Review required'}</span>`;
                    resultsGrid.appendChild(row);
                });
            } else {
                const row = document.createElement('div');
                row.className = 'desk-empty';
                row.textContent = lookupError ? `Request ${savedRequest.id} was saved. ${lookupError}` : `Request ${savedRequest.id} was saved. The provider returned no matched parts.`;
                resultsGrid.appendChild(row);
            }
            toast.push({ title:supplierConfirmed ? 'Supplier lookup completed' : lookup ? 'VIN decoded; fitment pending' : 'Fitment request saved', desc:`${savedRequest.id} is queued for staff confirmation.`, type:'success' });
        }).catch((error) => {
            statusIcon.innerHTML = '<i class="fas fa-triangle-exclamation" style="color:var(--accent-red);"></i>';
            statusTitle.textContent = 'Could not save request';
            resultsGrid.textContent = error.message;
            toast.push({title:'Could not save VIN request',desc:error.message,type:'danger'});
        });
    }

    /* ------------------------------------------------------------------------
       Calculator (#9, #12, #3)
       ------------------------------------------------------------------------ */
    function selectCarForCalculator(car) {
        state.calcVehicle = car;
        document.getElementById('calcVehicleName').textContent = `${car.year} ${car.make} ${car.model}`;
        document.getElementById('calcVehiclePrice').textContent = car.priceOnRequest ? 'Price on request' : formatPrice(car.price);
        updateCalculatorOutputs();
    }

    function updateCalculatorOutputs() {
        const car = state.calcVehicle || state.cars[2];
        if (!car.price || car.price <= 0) {
            M.renderOdometer(document.getElementById('calcDepositOdo'), 'Quote required');
            M.renderOdometer(document.getElementById('calcMonthlyOdo'), 'Quote required');
            return;
        }
        const pct = Number(document.getElementById('depositPctSlider').value || 30);
        const months = Number(document.getElementById('termMonthsSlider').value || 36);
        const deposit = Math.round(car.price * (pct / 100));
        const principal = car.price - deposit;
        const r = 0.135 / 12;
        const monthly = Math.round((principal * r * Math.pow(1 + r, months)) / (Math.pow(1 + r, months) - 1));
        M.renderOdometer(document.getElementById('calcDepositOdo'), formatPrice(deposit));
        M.renderOdometer(document.getElementById('calcMonthlyOdo'), formatPrice(monthly));
    }

    async function createCartRequest(type) {
        const form = document.getElementById('checkoutForm');
        if (!form || !form.reportValidity()) return null;

        const name = form.querySelector('#checkoutName').value.trim();
        const phone = form.querySelector('#checkoutPhone').value.trim();
        if (!name || !phone) return null;

        const items = state.cart.map((entry) => {
            const part = state.parts.find((item) => item.id === entry.id);
            return part ? {
                id: part.id,
                oem: part.oem,
                make: part.make,
                name: part.name,
                qty: entry.qty,
                unitPrice: part.price,
                fitment: 'Confirm by VIN',
                availability: 'Confirm local supply'
            } : null;
        }).filter(Boolean);
        const car = state.vehicleCart;
        const total = (car && !car.priceOnRequest ? car.price : 0) +
            items.reduce((sum, item) => sum + (Number(item.unitPrice) || 0) * item.qty, 0);

        return window.NyumbaStore.addRequest({
            type,
            customerName: name,
            phone,
            email: form.querySelector('#checkoutEmail').value.trim(),
            notes: form.querySelector('#checkoutNotes').value.trim(),
            total,
            vehicle: car ? {
                id: car.id,
                stockCode: car.stockCode,
                name: `${car.year} ${car.make} ${car.model}`,
                make: car.make,
                modelCode: car.modelCode || '',
                basePrice: car.price
            } : null,
            customization: car ? Object.assign({}, state.customization) : null,
            items
        });
    }

    function completeCartRequest(record, heading) {
        state.cart = [];
        state.vehicleCart = null;
        state.customization = defaultCustomization();
        state.customerDraft = { name: '', phone: '', email: '', notes: '' };
        updateHeaderCounts();
        showCartConfirmation(heading, `${record.id} saved. The team will confirm VIN fitment, local availability, and final pricing. No payment has been taken.`);
        toast.push({ title: 'Request sent', desc: `${record.id} is now visible in the admin requests page.`, type: 'success' });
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
                                persistYardState().catch(reportYardSaveError);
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
                        persistYardState().catch(reportYardSaveError);
                        updateBuildTotalOdo();
                        if (!state.buildList.length) renderBuildList();
                        toast.push({
                            title: 'Removed from build list',
                            desc: item.title,
                            type: 'info',
                            onUndo: () => {
                                state.buildList.push(snap);
                                persistYardState().catch(reportYardSaveError);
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
                persistYardState().catch(reportYardSaveError);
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
                persistYardState().catch(reportYardSaveError);
                toast.push({ title: 'Pick queue updated', desc: 'Warehouse sequence saved.', type: 'info' });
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
                persistYardState().catch(reportYardSaveError);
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

            row.querySelector('[data-act="dispatch"]')?.addEventListener('click', async () => {
                try {
                    await window.NyumbaStore.updateRequest(ord.id, { status:'Dispatched' });
                    ord.status = 'Dispatched'; swipeCtrl?.close(); renderYardOrders();
                    toast.push({ title:'Order dispatched', desc:`${ord.id} handed to courier.`, type:'success' });
                } catch (error) { toast.push({title:'Could not dispatch order',desc:error.message,type:'danger'}); }
            });

            row.querySelector('[data-act="archive"]')?.addEventListener('click', () => {
                const orderIndex = state.orders.findIndex((order) => order.id === ord.id);
                const archived = { id: ord.id, client: ord.customer, subject: ord.summary, date: 'Today' };
                M.collapseAndRemove(row, {
                    focusFallback: document.querySelector('#deskTabs [data-value="orders"]'),
                    onDone: async () => {
                        try { await window.NyumbaStore.updateRequest(ord.id, {status:'Completed'}); } catch (error) { toast.push({title:'Could not archive order',desc:error.message,type:'danger'}); renderYardOrders(); return; }
                        state.orders = state.orders.filter((o) => o.id !== ord.id);
                        state.archivedInquiries.unshift(archived);
                        persistYardState().catch(reportYardSaveError);
                        renderArchivedInquiries();
                        if (!state.orders.length) renderYardOrders();
                        toast.push({
                            title: 'Order archived',
                            desc: `${ord.id} moved to Archived tab.`,
                            type: 'info',
                            onUndo: () => {
                                state.archivedInquiries = state.archivedInquiries.filter((item) => item.id !== archived.id);
                                persistYardState().catch(reportYardSaveError);
                                state.orders.splice(Math.min(orderIndex, state.orders.length), 0, ord);
                                renderArchivedInquiries();
                                renderYardOrders();
                            }
                        });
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
                    focusFallback: document.querySelector('#deskTabs [data-value="orders"]'),
                    onDone: async () => {
                        try { await window.NyumbaStore.updateRequest(ord.id, { status: 'Cancelled' }); }
                        catch (error) { toast.push({ title: 'Could not cancel order', desc: error.message, type: 'danger' }); renderYardOrders(); return; }
                        state.orders = state.orders.filter((o) => o.id !== ord.id);
                        ord.status = 'Cancelled';
                        if (!state.orders.length) renderYardOrders();
                        toast.push({ title: 'Order cancelled', desc: `${ord.id} was marked cancelled.`, type: 'danger' });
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
                        <span class="desk-hint">Staff assignment pending</span>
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
                        focusFallback: document.querySelector('#deskTabs [data-value="quotes"]'),
                        onDone: async () => {
                            try { await window.NyumbaStore.updateRequest(qt.id, {status:'Cancelled'}); } catch (error) { toast.push({title:'Could not cancel quote',desc:error.message,type:'danger'}); renderQuoteRequests(); return; }
                            state.quoteRequests = state.quoteRequests.filter((q) => q.id !== qt.id);
                            if (!state.quoteRequests.length) renderQuoteRequests();
                            toast.push({ title: 'Quote cancelled', desc: `${qt.id} removed.`, type: 'danger' });
                        }
                    });
                }
            });

            row.querySelector('[data-act="dispatch"]')?.addEventListener('click', async () => {
                try {
                    await window.NyumbaStore.updateRequest(qt.id, {status:'Dispatched'});
                    swipeCtrl?.close(); toast.push({title:'Quote marked as dispatched',desc:`${qt.id} is marked Dispatched. Send the PDF through the configured notification provider.`,type:'success'});
                } catch (error) { toast.push({title:'Could not dispatch quote',desc:error.message,type:'danger'}); }
            });
            row.querySelector('[data-act="archive"]')?.addEventListener('click', () => {
                const quoteIndex = state.quoteRequests.findIndex((quote) => quote.id === qt.id);
                const archived = { id: qt.id, client: qt.client, subject: qt.items, date: 'Today' };
                M.collapseAndRemove(row, {
                    focusFallback: document.querySelector('#deskTabs [data-value="quotes"]'),
                    onDone: async () => {
                        try { await window.NyumbaStore.updateRequest(qt.id, {status:'Completed'}); } catch (error) { toast.push({title:'Could not archive quote',desc:error.message,type:'danger'}); renderQuoteRequests(); return; }
                        state.quoteRequests = state.quoteRequests.filter((q) => q.id !== qt.id);
                        state.archivedInquiries.unshift(archived);
                        persistYardState().catch(reportYardSaveError);
                        renderArchivedInquiries();
                        if (!state.quoteRequests.length) renderQuoteRequests();
                        toast.push({
                            title: 'Quote archived',
                            desc: `${qt.id} moved to Archived tab.`,
                            type: 'info',
                            onUndo: () => {
                                state.archivedInquiries = state.archivedInquiries.filter((item) => item.id !== archived.id);
                                persistYardState().catch(reportYardSaveError);
                                state.quoteRequests.splice(Math.min(quoteIndex, state.quoteRequests.length), 0, qt);
                                renderArchivedInquiries();
                                renderQuoteRequests();
                            }
                        });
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
                    focusFallback: document.querySelector('#deskTabs [data-value="quotes"]'),
                    onDone: () => {
                        state.wishlist.delete(key);
                        wishlistTouched = true;
                        persistWishlist();
                        updateHeaderCounts();
                        if (!state.wishlist.size) renderWishlistRows();
                        toast.push({
                            title: 'Removed from shortlist',
                            desc: title,
                            type: 'info',
                            onUndo: () => {
                                state.wishlist.add(key);
                                wishlistTouched = true;
                                persistWishlist();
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
                    focusFallback: document.querySelector('#deskTabs [data-value="archived"]'),
                    onDone: () => {
                        state.archivedInquiries = state.archivedInquiries.filter((a) => a.id !== item.id);
                        persistYardState().catch(reportYardSaveError);
                        if (!state.archivedInquiries.length) renderArchivedInquiries();
                        toast.push({
                            title: 'Archived inquiry cleared',
                            desc: item.client,
                            type: 'info',
                            onUndo: () => {
                                state.archivedInquiries.unshift(snap);
                                persistYardState().catch(reportYardSaveError);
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
                    <div><div>${escapeHtml(p.name)}</div><div class="search-res-meta">${escapeHtml(p.make)} · VIN fitment check required</div></div>
                    <span class="search-res-price">${p.quoteOnly ? 'Quote' : formatPrice(p.price)}</span>
                </button>`).join('');
        }
        if (matchedCars.length) {
            html += `<div class="search-res-group">Vehicles</div>`;
            html += matchedCars.slice(0, 3).map((c) => `
                <button type="button" class="search-res-item" data-search-kind="car" data-search-id="${c.id}">
                    <div><div>${escapeHtml(c.year + ' ' + c.make + ' ' + c.model)}</div><div class="search-res-meta">${escapeHtml(c.stockCode)} · ${escapeHtml(c.mileage)}</div></div>
                    <span class="search-res-price">${c.priceOnRequest ? 'Price on request' : formatPrice(c.price)}</span>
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
        populatePartVehicleOptions();

        // Loading screen fade
        window.addEventListener('load', () => {
            const screen = document.getElementById('loadingScreen');
            setTimeout(() => {
                screen?.classList.add('hidden');
                setTimeout(() => { if (screen) screen.style.display = 'none'; }, 580);
                // #13 Hero Headline reveal once screen clears, then restore #8 Magnetic Type span
                const heroEl = document.getElementById('heroHeadline');
                M.textDecode(heroEl, 'Precision Cars & Genuine Parts', { duration: 540 });
                setTimeout(() => {
                    if (!heroEl) return;
                    heroEl.innerHTML = 'Precision Cars &amp; <span class="sig-mag-type" data-mag-type>Genuine Parts</span>';
                    M.initSignatureVisuals(heroEl);
                }, M.prefersReducedMotion() ? 20 : 580);
            }, 650);
        });

        // Signature Visual Effects (Exploded View, Before/After, 3D Flip, X-Ray, Split-Flap, Dither)
        M.initSignatureVisuals(document);

        // #11 Dark Mode Wipe
        M.initThemeToggle(document.getElementById('themeToggleBtn'), {
            onToggle: (theme) => toast.push({ title: `${theme === 'light' ? 'Light' : 'Dark'} theme active`, desc: 'Preference saved automatically.', type: 'info', duration: 2400 })
        });

        // #8 Search Expand
        M.initSearchExpand(document.getElementById('headerSearch'), { onQuery: handleHeaderSearch });

        // #15 Avatar Fan-Out stacks
        const specialists = document.getElementById('deskSpecialistsStack');
        if (specialists) specialists.textContent = 'Staff assignment appears after a request is reviewed.';

        // #6 Button to Progress controls (initialized before #3 Magnetic so inner wrapper stays live)
        progressButtons.fitment = M.initProgressButton(document.getElementById('checkFitmentBtn'), { doneText: 'Request Saved' });
        progressButtons.upload = M.initProgressButton(document.getElementById('uploadLogbookBtn'), { doneText: 'File Selected' });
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
                    setTimeout(() => M.collapseAndRemove(el, {
                        focusFallback: document.getElementById('clearBuildHoldBtn')
                    }), idx * 55);
                });
                setTimeout(() => {
                    state.buildList = [];
                    persistYardState().catch(reportYardSaveError);
                    renderBuildList();
                    document.getElementById('clearBuildHoldBtn')?.focus();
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
        const fileInput = document.getElementById('logbookFileInput');
        document.getElementById('uploadLogbookBtn')?.addEventListener('click', () => fileInput?.click());
        fileInput?.addEventListener('change', () => {
            const file = fileInput.files && fileInput.files[0];
            if (!file) return;
            const statusEl = document.getElementById('logbookStatus');
            const allowed = new Set(['application/pdf','image/jpeg','image/png','image/webp']);
            if (!allowed.has(file.type) || file.size > 10 * 1024 * 1024) {
                toast.push({title:'File not accepted',desc:'Choose a PDF, JPEG, PNG, or WebP file no larger than 10 MB.',type:'warning'});
                fileInput.value = '';
                return;
            }
            let uploadedPath = '';
            let uploadError = '';
            progressButtons.upload.start(async (setProgress) => {
                try {
                const configResponse = await fetch('/api/config');
                const config = await configResponse.json();
                if (!configResponse.ok) throw new Error(config.error || 'Storage is unavailable.');
                const folder = crypto.randomUUID();
                const fileId = crypto.randomUUID();
                const ext = ({'application/pdf':'pdf','image/jpeg':'jpg','image/png':'png','image/webp':'webp'})[file.type];
                uploadedPath = `${folder}/${fileId}.${ext}`;
                await new Promise((resolve, reject) => {
                    const xhr = new XMLHttpRequest();
                    xhr.open('POST', `${config.supabaseUrl}/storage/v1/object/logbook-uploads/${uploadedPath}`);
                    xhr.setRequestHeader('apikey', config.publishableKey);
                    xhr.setRequestHeader('Content-Type', file.type);
                    xhr.upload.onprogress = (event) => { if (event.lengthComputable) setProgress(Math.min(95, event.loaded / event.total * 95)); };
                    xhr.onload = () => xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error('Upload failed. Please retry.'));
                    xhr.onerror = () => reject(new Error('Upload connection failed.'));
                    xhr.onabort = () => reject(new Error('Upload canceled.'));
                    xhr.send(file);
                });
                setProgress(100);
                return true;
                } catch (error) { uploadError=error.message; return false; }
            }, {doneText:'Uploaded'}).then((ok) => {
                if (!ok) { statusEl.textContent=uploadError||'Upload failed.'; statusEl.style.display='inline-flex'; toast.push({title:'Could not upload file',desc:statusEl.textContent,type:'danger'}); return; }
                pendingAttachmentPath = uploadedPath;
                statusEl.textContent = `${file.name} uploaded securely. Submit the VIN request to attach it.`;
                statusEl.style.display = 'inline-flex';
                statusEl.style.alignItems = 'center';
                statusEl.style.gap = '6px';
            }).catch((error) => {
                pendingAttachmentPath = null;
                statusEl.textContent = error.message;
                statusEl.style.display = 'inline-flex';
                toast.push({title:'Could not upload file',desc:error.message,type:'danger'});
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
            if (!state.cart.length && !state.vehicleCart) {
                toast.push({ title: 'Cart is empty', desc: 'Add a vehicle or OEM part request first.', type: 'warning' });
                return;
            }
            if (!document.getElementById('checkoutForm')?.reportValidity()) return;
            let record = null;
            let requestError = '';
            progressButtons.submitOrder.start(async (setProgress) => {
                setProgress(10);
                try { record = await createCartRequest(state.vehicleCart ? 'car-purchase' : 'parts-order'); setProgress(100); return !!record; }
                catch (error) { requestError=error.message; return false; }
            }, { doneText: 'Request Sent' }).then((ok) => {
                if (ok && record) completeCartRequest(record, 'Purchase Request Sent');
                else if (requestError) toast.push({ title: 'Could not save request', desc: requestError, type: 'danger' });
            });
        });

        document.getElementById('requestQuoteDrawerBtn')?.addEventListener('click', () => {
            if (!state.cart.length && !state.vehicleCart) return;
            if (!document.getElementById('checkoutForm')?.reportValidity()) return;
            let record = null;
            let requestError = '';
            progressButtons.requestQuote.start(async (setProgress) => {
                setProgress(10);
                try { record = await createCartRequest('quote'); setProgress(100); return !!record; }
                catch (error) { requestError=error.message; return false; }
            }, { doneText: 'Quote Sent' }).then((ok) => {
                if (ok && record) completeCartRequest(record, 'Quote Request Sent');
                else if (requestError) toast.push({ title: 'Could not save quote request', desc: requestError, type: 'danger' });
            });
        });

        // Guided Parts Finder Stepper (One-Question-At-A-Time + #6 + #18)
        const finderForm = document.getElementById('inquiryForm');
        if (finderForm) {
            const TOTAL_STEPS = 5;
            let currentStep = 1;
            const finderState = {
                category: 'Brakes & Rotors',
                condition: 'Genuine OEM',
                budget: 35000,
                delivery: 'Yard Pickup'
            };

            const budgetSlider = M.initVelocitySlider(document.getElementById('finderBudgetSliderWrap'), {
                formatValue: (v) => formatPrice(v),
                onChange: (v) => { finderState.budget = v; }
            });

            const stepBadge = document.getElementById('finderStepBadge');
            const progressFill = document.getElementById('finderProgressFill');
            const backBtn = document.getElementById('finderBackBtn');
            const nextBtn = document.getElementById('finderNextBtn');
            const submitBtn = document.getElementById('submitInquiryBtn');

            function showStep(n) {
                currentStep = Math.max(1, Math.min(TOTAL_STEPS, n));
                finderForm.querySelectorAll('[data-finder-step]').forEach((el) => {
                    el.classList.toggle('is-active', Number(el.dataset.finderStep) === currentStep);
                });
                if (stepBadge) stepBadge.textContent = `STEP ${currentStep} OF ${TOTAL_STEPS}`;
                if (progressFill) progressFill.style.transform = `scaleX(${(currentStep / TOTAL_STEPS).toFixed(2)})`;
                if (backBtn) backBtn.style.visibility = currentStep > 1 ? 'visible' : 'hidden';
                if (nextBtn) nextBtn.style.display = currentStep < TOTAL_STEPS ? 'inline-flex' : 'none';
                if (submitBtn) submitBtn.style.display = currentStep === TOTAL_STEPS ? 'inline-flex' : 'none';
                if (currentStep === 3) budgetSlider?.update();
            }

            finderForm.querySelectorAll('[data-vehicle-preset]').forEach((chip) => {
                chip.addEventListener('click', () => {
                    const inp = document.getElementById('finderVehicleInput');
                    if (inp) { inp.value = chip.dataset.vehiclePreset; inp.focus(); }
                });
            });

            function bindRadioGroup(attr, key) {
                const btns = finderForm.querySelectorAll(`[${attr}]`);
                btns.forEach((btn) => {
                    btn.addEventListener('click', () => {
                        btns.forEach((b) => { b.classList.remove('is-selected'); b.setAttribute('aria-checked', 'false'); });
                        btn.classList.add('is-selected');
                        btn.setAttribute('aria-checked', 'true');
                        finderState[key] = btn.getAttribute(attr);
                    });
                });
            }
            bindRadioGroup('data-finder-cat', 'category');
            bindRadioGroup('data-finder-cond', 'condition');
            bindRadioGroup('data-finder-deliv', 'delivery');

            backBtn?.addEventListener('click', () => showStep(currentStep - 1));
            nextBtn?.addEventListener('click', () => {
                if (currentStep === 1) {
                    const vInp = document.getElementById('finderVehicleInput');
                    if (vInp && !vInp.reportValidity()) return;
                }
                showStep(currentStep + 1);
            });

            finderForm.addEventListener('submit', (e) => {
                e.preventDefault();
                if (!finderForm.reportValidity()) return;
                const vehicle = document.getElementById('finderVehicleInput')?.value.trim() || 'Unspecified vehicle';
                const name = finderForm.querySelector('#inqName').value.trim();
                const phone = finderForm.querySelector('#inqPhone').value.trim();
                const email = finderForm.querySelector('#inqEmail').value.trim();
                const extra = finderForm.querySelector('#inqNotes').value.trim();
                const summaryLine = `${vehicle} | ${finderState.category} | ${finderState.condition} | Max ${formatPrice(finderState.budget)} | ${finderState.delivery} | ${name} (${phone})`;
                let request = null;
                let requestError = '';
                progressButtons.inquiry.start(async (setProgress) => {
                    setProgress(10);
                    try {
                        request = await window.NyumbaStore.addRequest({ type:'inquiry', customerName:name, phone, email, notes:extra ? `${summaryLine} - ${extra}` : summaryLine });
                        setProgress(100);
                        return true;
                    } catch (error) { requestError=error.message; return false; }
                }, { doneText:'Request Sent' }).then((ok) => {
                    if (!ok) {
                        if (requestError) toast.push({title:'Could not save request',desc:requestError,type:'danger'});
                        return;
                    }
                    const box = document.getElementById('inquiryConfirmBox');
                    const host = document.getElementById('inquiryCheckHost');
                    const summaryEl = document.getElementById('finderStaffSummary');
                    host.innerHTML = M.createCheckmarkSvg({ size:'md', playing:true, label:'Parts Request Sent' });
                    if (summaryEl) summaryEl.textContent = `${request.id}: ${summaryLine}`;
                    box.classList.add('is-visible');
                    toast.push({title:'Parts finder request saved',desc:`${request.id} queued for yard staff.`,type:'success'});
                    finderForm.reset();
                    showStep(1);
                });
            });
        }

        // Scroll AOS observer
        const observer = new IntersectionObserver((entries) => {
            entries.forEach((entry) => {
                if (entry.isIntersecting) entry.target.classList.add('aos-animate');
            });
        }, { threshold: 0.08, rootMargin: '0px 0px -30px 0px' });
        document.querySelectorAll('[data-aos]').forEach((el) => observer.observe(el));


        const yardLoginForm = document.getElementById('yardDeskLoginForm');
        yardLoginForm?.addEventListener('submit', async (event) => {
            event.preventDefault();
            const button = document.getElementById('yardDeskLoginBtn');
            const errorHost = document.getElementById('yardDeskLoginError');
            button.disabled = true;
            button.textContent = 'Signing in...';
            errorHost.hidden = true;
            try {
                const response = await fetch('/api/admin/login', {
                    method: 'POST', headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ email: yardLoginForm.elements.email.value.trim(), password: yardLoginForm.elements.password.value })
                });
                const result = await response.json();
                if (!response.ok) throw new Error(result.error || 'Sign in failed.');
                window.NyumbaStore.setToken(result.access_token);
                const [requestRows, savedState] = await Promise.all([window.NyumbaStore.loadRequests(), window.NyumbaStore.loadYardState()]);
                yardRevision = savedState.revision;
                state.buildList = Array.isArray(savedState.state.buildList) ? savedState.state.buildList : [];
                state.pickQueue = Array.isArray(savedState.state.pickQueue) ? savedState.state.pickQueue : [];
                state.priorityJobs = Array.isArray(savedState.state.priorityJobs) ? savedState.state.priorityJobs : [];
                state.archivedInquiries = Array.isArray(savedState.state.archivedInquiries) ? savedState.state.archivedInquiries : [];
                state.orders = requestRows.filter((r) => ['car-purchase','parts-order'].includes(r.type) && !['Cancelled','Completed'].includes(r.status)).map((r) => ({ id:r.id, customer:r.customerName, summary:r.vehicle?.name || (r.items||[]).map((i) => i.name).join(', ') || r.type, total:Number(r.total)||0, status:r.status }));
                state.quoteRequests = requestRows.filter((r) => r.type === 'quote' && !['Cancelled','Completed'].includes(r.status)).map((r) => ({ id:r.id, client:r.customerName, items:(r.items||[]).map((i) => i.name).join(', ') || 'Quote review', total:Number(r.total)||0, team:D.specialists }));
                document.getElementById('yardDeskLogin').hidden = true;
                document.getElementById('yardDeskPanel').hidden = false;
                renderBuildList(); renderPickQueue(); renderPriorityJobs(); renderYardOrders(); renderQuoteRequests(); renderArchivedInquiries();
                updateHeaderCounts();
            } catch (error) {
                window.NyumbaStore.setToken('');
                errorHost.textContent = error.message;
                errorHost.hidden = false;
            } finally {
                button.disabled = false;
                button.textContent = 'Sign in';
            }
        });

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
        restoreWishlist();
    });
})();
