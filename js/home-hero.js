/* =========================================================================
   Project Car Yard — Home hero & signature interactions
   Hero CarSceneStage (flagship), featured reel stage, split-flap board,
   brake before/after compare slider, exploded assembly (scroll + toggle),
   flip card and X-ray card. Loaded before gsap/motion-primitives/data.js,
   so catalogue-dependent counts poll briefly for NyumbaData / fitment.
   ========================================================================= */
(function () {
    'use strict';

    var M = window.NyumbaMotion || null;
    var REDUCED = M ? M.prefersReducedMotion :
        (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

    function $(sel, root) { return (root || document).querySelector(sel); }
    function $all(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
    function fleet() { return window.NyumbaFleet || { vehicles: [], flagshipOf: function () { return null; } }; }
    function mediaGet(vehicle) {
        return (window.NyumbaMedia && window.NyumbaMedia.getVehicleMedia(vehicle)) || null;
    }
    function prettyCond(c) {
        return String(c || '').replace(/_/g, ' ').replace(/\b\w/g, function (ch) { return ch.toUpperCase(); });
    }

    /* --------------------------- Hero stage ------------------------------ */
    var heroVehicle = fleet().flagshipOf('germany') || fleet().vehicles[0] || null;
    var heroStage = null;
    var heroCanvas = $('[data-home-scene]');
    if (heroCanvas && window.CarSceneStage && heroVehicle) {
        heroStage = new window.CarSceneStage(heroCanvas, {
            vehicle: heroVehicle,
            mediaGet: mediaGet,
            photoEl: $('[data-home-photo]'),
            creditEl: $('[data-home-credit]')
        });
        if (window.SceneBudget && window.SceneBudget.prioritize) window.SceneBudget.prioritize(heroStage);
        var label = $('[data-home-stage-label]');
        var timeBtn = $('[data-home-time]');
        var condBtn = $('[data-home-condition]');
        function paintControls() {
            if (timeBtn) timeBtn.textContent = heroStage.timeOfDay === 'day' ? 'Day' : 'Night';
            if (condBtn) condBtn.textContent = prettyCond(heroStage.currentCondition());
            if (label) label.textContent = 'FLAGSHIP / ' + heroVehicle.make + ' ' + heroVehicle.model +
                ' / ' + prettyCond(heroStage.currentCondition()).toUpperCase();
        }
        paintControls();
        setInterval(paintControls, 900);
        if (timeBtn) timeBtn.addEventListener('click', function () { heroStage.toggleTime(); paintControls(); });
        if (condBtn) condBtn.addEventListener('click', function () { heroStage.next(); paintControls(); });
    }

    /* Matched-catalogue count (needs data.js + fitment catalogue) */
    function updateMatchedCount() {
        var host = document.getElementById('heroMatchedParts');
        if (!host || !heroVehicle || !window.NyumbaFitment || !window.NyumbaData) return false;
        var n = window.NyumbaFitment.matchedCount(heroVehicle);
        host.textContent = n > 0 ? String(n) : '—';
        return n > 0;
    }
    var matchedTries = 0;
    var matchedTimer = setInterval(function () {
        matchedTries++;
        if (updateMatchedCount() || matchedTries > 40) clearInterval(matchedTimer);
    }, 150);

    /* --------------------------- Split-flap board ------------------------ */
    var flap = document.getElementById('heroSplitFlap');
    var flapWord = document.getElementById('splitFlapWord');
    if (flap && flapWord && !REDUCED) {
        var words = ['BRAKES', 'SUSPENSION', 'FILTERS', 'EV THERMAL', 'HEAVY PARTS', 'CLASSIC TRIM'];
        var wi = 0;
        setInterval(function () {
            wi = (wi + 1) % words.length;
            flap.classList.remove('is-flipping');
            /* restart animation */
            void flap.offsetWidth;
            flapWord.textContent = words[wi];
            flap.classList.add('is-flipping');
        }, 2800);
    }

    /* ---------------------- Before / after compare ----------------------- */
    var compare = document.getElementById('heroCompare');
    if (compare) {
        var split = 54;
        function setSplit(pct, announce) {
            split = Math.max(4, Math.min(96, pct));
            compare.style.setProperty('--split', split + '%');
            compare.setAttribute('aria-valuenow', String(Math.round(split)));
            if (announce !== false) { /* keep aria live via attribute only */ }
        }
        setSplit(split);
        var dragging = false;
        function fromEvent(ev) {
            var r = compare.getBoundingClientRect();
            var x = (ev.touches && ev.touches[0] ? ev.touches[0].clientX : ev.clientX) - r.left;
            setSplit((x / r.width) * 100);
        }
        compare.addEventListener('pointerdown', function (ev) { dragging = true; compare.setPointerCapture(ev.pointerId); fromEvent(ev); });
        compare.addEventListener('pointermove', function (ev) { if (dragging) fromEvent(ev); });
        compare.addEventListener('pointerup', function () { dragging = false; });
        compare.addEventListener('pointercancel', function () { dragging = false; });
        compare.addEventListener('keydown', function (ev) {
            if (ev.key === 'ArrowLeft') { ev.preventDefault(); setSplit(split - 4); }
            if (ev.key === 'ArrowRight') { ev.preventDefault(); setSplit(split + 4); }
            if (ev.key === 'Home') { ev.preventDefault(); setSplit(4); }
            if (ev.key === 'End') { ev.preventDefault(); setSplit(96); }
        });
    }

    /* --------------------------- Exploded view --------------------------- */
    var explodedStage = document.getElementById('explodedStage');
    var explodedBtn = document.getElementById('explodedToggleBtn');
    var explodedManual = null; /* null = scroll-driven */
    function setExplode(v) {
        if (explodedStage) explodedStage.style.setProperty('--explode', String(v));
    }
    if (explodedStage) {
        setExplode(0);
        var ticking = false;
        function onScrollExplode() {
            if (explodedManual !== null || REDUCED) return;
            var r = explodedStage.getBoundingClientRect();
            var vh = window.innerHeight || 800;
            var p = 1 - ((r.top + r.height / 2) / vh); /* 0 bottom -> 1 centre-ish */
            p = Math.max(0, Math.min(1, (p - 0.15) / 0.6));
            setExplode(p);
        }
        window.addEventListener('scroll', function () {
            if (ticking) return;
            ticking = true;
            requestAnimationFrame(function () { onScrollExplode(); ticking = false; });
        }, { passive: true });
        onScrollExplode();
    }
    if (explodedBtn) {
        explodedBtn.addEventListener('click', function () {
            var cur = parseFloat(getComputedStyle(explodedStage).getPropertyValue('--explode')) || 0;
            explodedManual = cur > 0.5 ? 0 : 1;
            explodedBtn.setAttribute('aria-pressed', explodedManual === 1 ? 'true' : 'false');
            var labelSpan = explodedBtn.querySelector('span');
            if (labelSpan) labelSpan.textContent = explodedManual === 1 ? 'Collapse Layers' : 'Expand Layers';
            setExplode(explodedManual);
            if (explodedManual === 0) {
                /* collapsing by hand hands control back to scroll on the next frame */
                setTimeout(function () { explodedManual = null; onScrollExplodeSafe(); }, 60);
            }
        });
        function onScrollExplodeSafe() {
            if (explodedStage) {
                var r = explodedStage.getBoundingClientRect();
                var vh = window.innerHeight || 800;
                var p = Math.max(0, Math.min(1, (1 - ((r.top + r.height / 2) / vh) - 0.15) / 0.6));
                setExplode(p);
            }
        }
    }

    /* --------------------------- Flip + X-ray cards ---------------------- */
    var flipCard = document.getElementById('sigFlipCard');
    $all('[data-flip-toggle]').forEach(function (btn) {
        btn.addEventListener('click', function () {
            if (!flipCard) return;
            var back = flipCard.classList.toggle('is-back');
            flipCard.classList.toggle('is-front', !back);
            btn.setAttribute('aria-pressed', back ? 'true' : 'false');
            var labelSpan = btn.querySelector('span');
            if (labelSpan) labelSpan.textContent = back ? 'Front View' : 'Flip to Specs';
        });
    });
    var xrayCard = document.getElementById('sigXrayCard');
    var xrayBtn = document.getElementById('xrayToggleBtn');
    if (xrayBtn && xrayCard) {
        xrayBtn.addEventListener('click', function () {
            var on = xrayCard.classList.toggle('is-xray');
            xrayBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
            var labelSpan = xrayBtn.querySelector('span');
            if (labelSpan) labelSpan.textContent = on ? 'X-Ray Unlock' : 'X-Ray Lock';
        });
    }

    /* --------------------------- Featured reel --------------------------- */
    var featuredVehicle = fleet().flagshipOf('japan') || heroVehicle;
    var featuredStage = null;
    var reelCanvas = $('[data-featured-reel]');
    if (reelCanvas && window.CarSceneStage && featuredVehicle) {
        featuredStage = new window.CarSceneStage(reelCanvas, {
            vehicle: featuredVehicle,
            mediaGet: mediaGet,
            timeOfDay: 'day'
        });
        if (window.SceneBudget && window.SceneBudget.prioritize) window.SceneBudget.prioritize(featuredStage);
        var playBtn = $('[data-featured-reel-play]');
        var timeBtn2 = $('[data-featured-reel-time]');
        function paintReel() {
            if (playBtn) playBtn.textContent = featuredStage.playing ? 'Pause' : 'Play';
            if (timeBtn2) timeBtn2.textContent = featuredStage.timeOfDay === 'day' ? 'Night' : 'Day';
        }
        paintReel();
        setInterval(paintReel, 900);
        if (playBtn) playBtn.addEventListener('click', function () {
            if (featuredStage.playing) featuredStage.pause(); else featuredStage.play();
            paintReel();
        });
        if (timeBtn2) timeBtn2.addEventListener('click', function () { featuredStage.toggleTime(); paintReel(); });
        /* Optional verified video replaces canvas when manifest provides one */
        var video = $('[data-featured-reel-video]');
        var media = mediaGet(featuredVehicle);
        var vids = media && media.videos ? Object.keys(media.videos).map(function (k) { return media.videos[k]; }) : [];
        var firstVideo = vids.filter(Boolean)[0];
        if (video && firstVideo) {
            video.src = firstVideo;
            video.hidden = false;
            reelCanvas.style.visibility = 'hidden';
            var credit = $('[data-featured-reel-credit]');
            if (credit && media.credit) { credit.hidden = false; credit.textContent = media.credit + (media.license ? ' · ' + media.license : ''); }
        } else if (media && media.heroImage) {
            /* Verified photo replaces the procedural reel */
            var photoWrap = $('[data-featured-reel-photo]');
            var photoImg = $('[data-featured-reel-image]');
            if (photoWrap && photoImg) {
                photoImg.src = media.heroImage;
                photoImg.alt = featuredVehicle.make + ' ' + featuredVehicle.model;
                photoWrap.hidden = false;
                reelCanvas.style.visibility = 'hidden';
                if (featuredStage.pause) featuredStage.pause();
                var pcredit = $('[data-featured-reel-credit]');
                if (pcredit && media.credit) { pcredit.hidden = false; pcredit.textContent = 'Photo: ' + media.credit + (media.license ? ' \u00b7 ' + media.license : ''); }
            }
        }
    }

    window.NyumbaHomeHero = {
        heroVehicle: heroVehicle,
        heroStage: heroStage,
        featuredVehicle: featuredVehicle,
        featuredStage: featuredStage,
        refreshMatchedCount: updateMatchedCount
    };
})();
