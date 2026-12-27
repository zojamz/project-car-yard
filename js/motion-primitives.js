/* =========================================================================
   Project Car Yard — Motion primitives (loaded on index + cars pages)
   Carousel paging with dots, drag/keyboard reorder lists, text-decode on
   mount, slider painting. Delegates shared helpers to NyumbaMotion.
   ========================================================================= */
(function () {
    'use strict';

    var M = window.NyumbaMotion || null;
    var REDUCED = (M && M.prefersReducedMotion) ||
        (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

    function $(sel, root) { return (root || document).querySelector(sel); }
    function $all(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

    /* ------------------------------ Carousels ---------------------------- */
    function initCarousel(carousel) {
        if (!carousel || carousel.dataset.carouselBound) return;
        carousel.dataset.carouselBound = '1';
        var track = carousel.querySelector('.m-carousel-track');
        if (!track) return;
        var prev = carousel.querySelector('[data-carousel-prev]');
        var next = carousel.querySelector('[data-carousel-next]');
        var dotsHost = carousel.querySelector('.m-carousel-dots');

        function pageStep() {
            var vp = carousel.querySelector('.m-carousel-viewport') || track;
            return Math.max(240, vp.clientWidth * 0.85);
        }
        function go(dir) {
            track.scrollBy({ left: dir * pageStep(), behavior: REDUCED ? 'auto' : 'smooth' });
        }
        if (prev) prev.addEventListener('click', function () { go(-1); });
        if (next) next.addEventListener('click', function () { go(1); });

        function buildDots() {
            if (!dotsHost) return;
            dotsHost.innerHTML = '';
            var count = Math.max(1, Math.ceil(track.scrollWidth / Math.max(1, track.clientWidth)));
            if (count <= 1) return;
            for (var i = 0; i < count; i++) {
                (function (idx) {
                    var b = document.createElement('button');
                    b.type = 'button';
                    b.setAttribute('aria-label', 'Go to carousel page ' + (idx + 1));
                    b.addEventListener('click', function () {
                        track.scrollTo({ left: idx * track.clientWidth, behavior: REDUCED ? 'auto' : 'smooth' });
                    });
                    dotsHost.appendChild(b);
                })(i);
            }
            paintDots();
        }
        function paintDots() {
            if (!dotsHost) return;
            var idx = Math.round(track.scrollLeft / Math.max(1, track.clientWidth));
            $all('button', dotsHost).forEach(function (b, i) {
                b.classList.toggle('is-active', i === idx);
            });
        }
        var ticking = false;
        track.addEventListener('scroll', function () {
            if (ticking) return;
            ticking = true;
            requestAnimationFrame(function () { paintDots(); ticking = false; });
        }, { passive: true });
        window.addEventListener('resize', buildDots);
        buildDots();
        setTimeout(buildDots, 350);
        return { go: go, refresh: buildDots };
    }
    function initCarousels(root) {
        return $all('.m-carousel', root || document).reduce(function (acc, c) {
            var api = initCarousel(c);
            if (api) acc.push(api);
            return acc;
        }, []);
    }

    /* --------------------------- Drag reorder ---------------------------- */
    /* Pointer drag on .drag-handle + keyboard: focus row, Space lifts,
       ArrowUp/Down moves, Space drops, Esc cancels. Calls onReorder(items)
       with the reordered row elements' data-id order. */
    function initDragList(listEl, onReorder) {
        if (!listEl || listEl.dataset.dragBound) return;
        listEl.dataset.dragBound = '1';

        function rows() { return $all('.drag-row', listEl); }
        function commit() {
            var order = rows().map(function (r) { return r.getAttribute('data-id'); });
            if (onReorder) onReorder(order);
        }
        function moveRow(row, dir) {
            if (dir < 0 && row.previousElementSibling) listEl.insertBefore(row, row.previousElementSibling);
            else if (dir > 0 && row.nextElementSibling) listEl.insertBefore(row.nextElementSibling, row);
            else return false;
            return true;
        }

        /* Keyboard */
        listEl.addEventListener('keydown', function (ev) {
            var row = ev.target.closest ? ev.target.closest('.drag-row') : null;
            if (!row) return;
            if (ev.key === ' ' && (!row.classList.contains('is-lifted') || ev.target === row)) {
                /* Space on the handle or row toggles lift when row is focused */
                if (document.activeElement === row) {
                    ev.preventDefault();
                    row.classList.toggle('is-lifted');
                    row.setAttribute('aria-grabbed', row.classList.contains('is-lifted') ? 'true' : 'false');
                }
            } else if (ev.key === 'ArrowUp' && row.classList.contains('is-lifted')) {
                ev.preventDefault(); if (moveRow(row, -1)) commit();
            } else if (ev.key === 'ArrowDown' && row.classList.contains('is-lifted')) {
                ev.preventDefault(); if (moveRow(row, 1)) commit();
            } else if (ev.key === 'Escape' && row.classList.contains('is-lifted')) {
                row.classList.remove('is-lifted');
            }
        });
        listEl.addEventListener('keyup', function (ev) {
            var row = ev.target.closest ? ev.target.closest('.drag-row') : null;
            if (!row) return;
            if (ev.key === ' ' && row.classList.contains('is-lifted') && document.activeElement === row) {
                row.classList.remove('is-lifted');
                row.setAttribute('aria-grabbed', 'false');
                commit();
            }
        });

        /* Pointer drag via handle */
        listEl.addEventListener('pointerdown', function (ev) {
            var handle = ev.target.closest ? ev.target.closest('.drag-handle') : null;
            var row = ev.target.closest ? ev.target.closest('.drag-row') : null;
            if (!handle || !row || REDUCED) return;
            ev.preventDefault();
            var startY = ev.clientY;
            var rowH = row.offsetHeight + 8;
            row.classList.add('is-dragging');
            row.style.zIndex = '5';
            function onMove(e) {
                var dy = e.clientY - startY;
                row.style.transform = 'translateY(' + dy + 'px)';
                var steps = Math.round(dy / rowH);
                if (steps !== 0) {
                    /* move in DOM as thresholds cross */
                    var cur = rows().indexOf(row);
                    var target = Math.max(0, Math.min(rows().length - 1, cur + steps));
                    if (target !== cur) {
                        var ref = rows()[target];
                        if (steps > 0) listEl.insertBefore(row, ref.nextElementSibling);
                        else listEl.insertBefore(row, ref);
                        startY = e.clientY - (dy - steps * rowH);
                    }
                }
            }
            function onUp() {
                document.removeEventListener('pointermove', onMove);
                document.removeEventListener('pointerup', onUp);
                row.classList.remove('is-dragging');
                row.style.transform = '';
                row.style.zIndex = '';
                commit();
            }
            document.addEventListener('pointermove', onMove);
            document.addEventListener('pointerup', onUp);
        });
    }

    /* ------------------------------ Text decode -------------------------- */
    function initTextDecode(root) {
        $all('[data-mag-type]', root || document).forEach(function (el) {
            if (el.dataset.decodeBound) return;
            el.dataset.decodeBound = '1';
            if (M && M.decodeText) M.decodeText(el);
        });
    }

    /* ------------------------------ Auto init ---------------------------- */
    function autoInit() {
        initCarousels(document);
        initTextDecode(document);
        if (M) M.initVSliders(document);
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', autoInit);
    else autoInit();

    window.NyumbaMotionPrimitives = {
        initCarousel: initCarousel,
        initCarousels: initCarousels,
        initDragList: initDragList,
        initTextDecode: initTextDecode,
        decodeText: function (el, text) { if (M) M.decodeText(el, text); }
    };
    /* Let app.js re-init carousels after dynamic tracks render */
    window.NyumbaInitCarousels = initCarousels;
})();
