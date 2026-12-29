/* ============================================================
   Project Car Yard — Motifiti-style marketplace UI
   ============================================================ */

(function () {
    'use strict';

    /* ---------- Data ---------- */
    var D = window.NyumbaData || {};
    var allCars = (D.inventory || []).slice();

    /* ---------- State ---------- */
    var state = {
        query: '',
        budget: 'all',
        year: 'all',
        location: 'all',
        body: 'all',
        fuel: 'all',
        seller: 'all',
        sort: 'mixed',
        page: 1,
        pageSize: 20
    };

    /* ---------- Helpers ---------- */
    function esc(s) { return s == null ? '' : String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
    function ksh(n) { return 'KES ' + Number(n || 0).toLocaleString(); }

    function matchesFilters(car) {
        if (state.query) {
            var q = state.query.toLowerCase();
            var haystack = ((car.make || '') + ' ' + (car.model || '') + ' ' + (car.yearLabel || '')).toLowerCase();
            if (haystack.indexOf(q) === -1) return false;
        }
        if (state.budget !== 'all') {
            var p = car.price || 0;
            if (state.budget === 'under1m' && p >= 1000000) return false;
            if (state.budget === '1m-2m' && (p < 1000000 || p > 2000000)) return false;
            if (state.budget === '2m-5m' && (p < 2000000 || p > 5000000)) return false;
            if (state.budget === 'over5m' && p <= 5000000) return false;
        }
        if (state.year !== 'all') {
            var y = car.year || parseInt(car.yearLabel || '0', 10) || 0;
            if (state.year === '2022+' && y < 2022) return false;
            if (state.year === '2019-2021' && (y < 2019 || y > 2021)) return false;
            if (state.year === '2015-2018' && (y < 2015 || y > 2018)) return false;
            if (state.year === '2010-2014' && (y < 2010 || y > 2014)) return false;
            if (state.year === '2009-' && y > 2009) return false;
        }
        if (state.location !== 'all') {
            if (state.location === 'direct-import') {
                if (car.origin !== 'Foreign Used Import') return false;
            } else if (state.location === 'kenya') {
                if (car.origin !== 'Kenyan Used') return false;
            }
        }
        if (state.body !== 'all' && car.bodyType !== state.body) return false;
        if (state.fuel !== 'all' && car.fuel !== state.fuel) return false;
        if (state.seller !== 'all') {
            var isDealer = car.sellerType === 'Dealer';
            if (state.seller === 'dealer' && !isDealer) return false;
            if (state.seller === 'private' && isDealer) return false;
        }
        return true;
    }

    function sortCars(list) {
        var out = list.slice();
        switch (state.sort) {
            case 'price-asc': out.sort(function (a, b) { return a.price - b.price; }); break;
            case 'price-desc': out.sort(function (a, b) { return b.price - a.price; }); break;
            case 'year-desc': out.sort(function (a, b) { return (b.year || 0) - (a.year || 0); }); break;
            case 'year-asc': out.sort(function (a, b) { return (a.year || 0) - (b.year || 0); }); break;
            case 'newly': break; // keep insertion order
            case 'longest': out.reverse(); break;
            default: break; // mixed
        }
        return out;
    }

    /* ---------- Media (hero image + angles) ---------- */
    function userMediaEntry(slug) {
        var reg = window.NyumbaUserMedia && window.NyumbaUserMedia.vehicles ? window.NyumbaUserMedia.vehicles : {};
        return reg[slug] || null;
    }
    function heroImageFor(slug) {
        var u = userMediaEntry(slug);
        if (u && u.heroImage) return u.heroImage;
        var reg = window.NyumbaMedia && window.NyumbaMedia.registry ? window.NyumbaMedia.registry : {};
        var entry = reg.vehicles && reg.vehicles[slug];
        if (entry && entry.heroImage) return entry.heroImage;
        return null;
    }
    function angleImagesFor(slug) {
        var imgs = [];
        var u = userMediaEntry(slug);
        if (u) {
            var ua = u.angles || {};
            var order = ['hero', 'front', 'left_side', 'right_side', 'rear', 'dashboard', 'trunk', 'engine'];
            order.forEach(function (k) { if (ua[k] && ua[k].src && imgs.indexOf(ua[k].src) === -1) imgs.push(ua[k].src); });
            Object.keys(ua).filter(function (k) { return /^alternate_\d+$/.test(k); }).sort().forEach(function (k) {
                if (ua[k] && ua[k].src && imgs.indexOf(ua[k].src) === -1) imgs.push(ua[k].src);
            });
            if (u.heroImage && imgs.indexOf(u.heroImage) === -1) imgs.unshift(u.heroImage);
            if (Array.isArray(u.videos)) u.videos.forEach(function (v) { if (imgs.indexOf(v) === -1) imgs.push(v); });
        }
        var reg = window.NyumbaMedia && window.NyumbaMedia.registry ? window.NyumbaMedia.registry : {};
        var entry = reg.vehicles && reg.vehicles[slug];
        if (entry) {
            var angles = entry.angles || {};
            var order2 = ['hero', 'front', 'left_side', 'right_side', 'rear', 'dashboard', 'trunk', 'engine'];
            order2.forEach(function (k) { if (angles[k] && angles[k].src && imgs.indexOf(angles[k].src) === -1) imgs.push(angles[k].src); });
            Object.keys(angles).filter(function (k) { return /^alternate_\d+$/.test(k); }).sort().forEach(function (k) {
                if (angles[k] && angles[k].src && imgs.indexOf(angles[k].src) === -1) imgs.push(angles[k].src);
            });
            if (entry.heroImage && imgs.indexOf(entry.heroImage) === -1) imgs.unshift(entry.heroImage);
        }
        return imgs;
    }

    /* ---------- Render ---------- */
    var carGrid = document.getElementById('carGrid');
    var inventoryCount = document.getElementById('inventoryCount');
    var inventoryPage = document.getElementById('inventoryPage');
    var inventoryPages = document.getElementById('inventoryPages');
    var prevBtn = document.getElementById('prevBtn');
    var nextBtn = document.getElementById('nextBtn');
    var paginationRange = document.getElementById('paginationRange');
    var sortSelect = document.getElementById('sortSelect');
    var carCountEl = document.getElementById('carCount');

    if (!carGrid) return;

    function render() {
        var filtered = allCars.filter(matchesFilters);
        var sorted = sortCars(filtered);

        var total = sorted.length;
        var totalPages = Math.max(1, Math.ceil(total / state.pageSize));
        if (state.page > totalPages) state.page = totalPages;
        if (state.page < 1) state.page = 1;

        var start = (state.page - 1) * state.pageSize;
        var pageItems = sorted.slice(start, start + state.pageSize);

        inventoryCount.textContent = total;
        inventoryPage.textContent = state.page;
        inventoryPages.textContent = totalPages;
        paginationRange.textContent = 'Showing ' + (total ? start + 1 : 0) + ' to ' + Math.min(start + pageItems.length, total) + ' of ' + total;

        prevBtn.disabled = state.page === 1;
        nextBtn.disabled = state.page >= totalPages;

        var html = pageItems.map(function (car) {
            var imgs = angleImagesFor(car.vehicleSlug);
            var hero = (car.imageUrls && car.imageUrls[0]) || imgs[0] || '/images/car-placeholder.svg';
            var make = esc(car.make || '');
            var model = esc(car.model || '');
            var yearLabel = esc(car.yearLabel || '');
            var mileage = esc(car.mileage || '—');
            var cc = car.cc ? car.cc + 'cc' : '—';
            var fuel = esc(car.fuel || '—');
            var transmission = esc(car.transmission || '—');
            var origin = esc(car.origin || '—');
            var location = esc(car.location || '—');
            var price = ksh(car.price || 0);
            var seller = esc(car.seller || 'Seller');
            var pro = car.proSeller ? '<span class="pro-badge">Pro Seller</span>' : '';
            var contact = car.listingId && car.phone
                ? '<a class="listing-contact" href="tel:' + encodeURIComponent(car.phone) + '">Contact seller</a>'
                : '';

            return '<article class="car-card">' +
                '<img src="' + esc(hero) + '" alt="' + esc(yearLabel + ' ' + make + ' ' + model) + '" loading="lazy" onerror="this.onerror=null;this.src=\'/images/car-placeholder.svg\';">' +
                '<div class="card-body">' +
                '<div class="card-title">' + yearLabel + ' ' + make + ' ' + model + '</div>' +
                '<div class="card-specs">' +
                '<span>' + mileage + ' km</span>' +
                '<span>' + cc + '</span>' +
                '<span>' + fuel + '</span>' +
                '<span>' + transmission + '</span>' +
                '</div>' +
                '<div class="card-specs" style="margin-top:4px">' +
                '<span>' + origin + '</span>' +
                '<span>' + location + '</span>' +
                '</div>' +
                '<div class="card-footer">' +
                '<span class="card-price">' + price + '</span>' +
                '<div class="card-seller">' +
                '<div class="seller-logo">' + (make.charAt(0) || 'S') + '</div>' +
                '<span>' + seller + pro + '</span>' +
                contact +
                '</div>' +
                '</div>' +
                '</div>' +
                '</article>';
        }).join('');

        carGrid.innerHTML = html;
    }

    /* ---------- Pill filter toggling ---------- */
    function setupPills(groupId, filterKey) {
        var group = document.getElementById(groupId);
        if (!group) return;
        group.querySelectorAll('.pill').forEach(function (pill) {
            pill.addEventListener('click', function () {
                group.querySelectorAll('.pill').forEach(function (p) { p.classList.remove('active'); });
                pill.classList.add('active');
                state[filterKey] = pill.getAttribute('data-value');
                state.page = 1;
                render();
            });
        });
    }

    setupPills('budgetPills', 'budget');
    setupPills('yearPills', 'year');
    setupPills('locationPills', 'location');
    setupPills('bodyPills', 'body');
    setupPills('fuelPills', 'fuel');
    setupPills('sellerPills', 'seller');

    /* ---------- Search ---------- */
    var searchInput = document.getElementById('searchInput');
    var searchBtn = document.getElementById('searchBtn');
    function doSearch() {
        state.query = (searchInput && searchInput.value) ? searchInput.value.trim() : '';
        state.page = 1;
        render();
    }
    if (searchBtn) searchBtn.addEventListener('click', doSearch);
    if (searchInput) searchInput.addEventListener('keydown', function (e) { if (e.key === 'Enter') doSearch(); });

    function setQuickPill(groupId, value) {
        var group = document.getElementById(groupId);
        if (!group) return;
        group.querySelectorAll('.pill').forEach(function (pill) {
            pill.classList.toggle('active', pill.getAttribute('data-value') === value);
        });
    }
    function wireQuickLinks(hostId) {
        var host = document.getElementById(hostId);
        if (!host) return;
        host.querySelectorAll('a').forEach(function (link) {
            link.addEventListener('click', function (event) {
                event.preventDefault();
                var text = link.textContent.trim();
                if (/^used cars for sale in kenya$/i.test(text)) {
                    state.location = 'kenya';
                    state.query = '';
                    setQuickPill('locationPills', 'kenya');
                } else {
                    var label = text.replace(/\s+\d+$/, '');
                    var bodyType = label.toLowerCase() === 'hatchback (dudu)' ? 'Hatchback (Dudu)' :
                        label.toLowerCase() === 'station wagon' ? 'Station Wagon' :
                        ['SUV', 'Saloon', 'Motorbike'].find(function (item) { return item.toLowerCase() === label.toLowerCase(); });
                    if (bodyType) {
                        state.body = bodyType;
                        state.query = '';
                        setQuickPill('bodyPills', bodyType);
                    } else {
                        state.query = label;
                        if (searchInput) searchInput.value = label;
                    }
                }
                state.page = 1;
                render();
                var inventory = document.getElementById('inventory');
                if (inventory) inventory.scrollIntoView({ behavior: 'smooth', block: 'start' });
            });
        });
    }
    wireQuickLinks('makeLinks');
    wireQuickLinks('popularLinks');

    /* ---------- Apply filters button (explicit apply like Motifiti) ---------- */
    var applyBtn = document.getElementById('applyFilters');
    if (applyBtn) applyBtn.addEventListener('click', function () {
        state.page = 1;
        render();
    });

    /* ---------- Sort ---------- */
    if (sortSelect) {
        sortSelect.addEventListener('change', function () {
            state.sort = sortSelect.value;
            state.page = 1;
            render();
        });
    }

    /* ---------- Pagination ---------- */
    if (prevBtn) prevBtn.addEventListener('click', function () { if (state.page > 1) { state.page--; render(); } });
    if (nextBtn) nextBtn.addEventListener('click', function () { state.page++; render(); });

    /* ---------- Car count ---------- */
    if (carCountEl) carCountEl.textContent = 'Search ' + allCars.length + ' cars for sale from dealers and private sellers across Kenya.';

    /* ---------- Approved seller listings ---------- */
    if (typeof fetch === 'function') {
        fetch('/api/listings').then(function (response) {
            if (!response.ok) throw new Error('Listings unavailable');
            return response.json();
        }).then(function (data) {
            var listings = Array.isArray(data.listings) ? data.listings : [];
            var existingIds = {};
            allCars.forEach(function (car) { existingIds[car.id] = true; });
            listings.forEach(function (listing) {
                if (!listing || !listing.id || existingIds[listing.id]) return;
                allCars.push({
                    id: listing.id,
                    listingId: listing.id,
                    make: listing.make,
                    model: listing.model,
                    year: listing.year,
                    yearLabel: String(listing.year || ''),
                    price: listing.price,
                    mileage: listing.mileage,
                    bodyType: listing.bodyType,
                    fuel: listing.fuel,
                    transmission: listing.transmission,
                    location: listing.location,
                    condition: listing.condition,
                    seller: listing.seller,
                    phone: listing.phone,
                    sellerType: listing.sellerType,
                    imageUrls: Array.isArray(listing.imageUrls) ? listing.imageUrls : [],
                    origin: 'Kenyan Used'
                });
                existingIds[listing.id] = true;
            });
            if (carCountEl) carCountEl.textContent = 'Search ' + allCars.length + ' cars for sale from dealers and private sellers across Kenya.';
            state.page = 1;
            render();
        }).catch(function () {
            /* The static inventory remains usable when the backend is offline. */
        });
    }

    /* ---------- Init ---------- */
    render();
})();
