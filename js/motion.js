/* =========================================================================
   Project Car Yard — NyumbaMotion
   Theme toggle, toasts, magnetic CTAs, scroll reveal, search expand,
   pill tabs, sliders, hold-to-confirm, checkmark SVG, formatters.
   Loaded on index / admin / spec-sheet. No dependencies.
   ========================================================================= */
(function () {
    'use strict';

    var REDUCED = typeof window !== 'undefined' && window.matchMedia &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var FINE = typeof window !== 'undefined' && window.matchMedia &&
        window.matchMedia('(hover: hover) and (pointer: fine)').matches;

    function $(sel, root) { return (root || document).querySelector(sel); }
    function $all(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

    function escapeHtml(str) {
        return String(str == null ? '' : str)
            .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    }

    function formatNum(n) {
        return Number(n || 0).toLocaleString('en-KE');
    }
    function formatKsh(n) { return 'Ksh ' + formatNum(round0(n)); }
    function round0(n) { return Math.round(Number(n) || 0); }

    /* ------------------------------ Theme -------------------------------- */
    function getTheme() {
        return document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
    }
    function setTheme(theme) {
        document.documentElement.setAttribute('data-theme', theme === 'dark' ? 'dark' : 'light');
        try { localStorage.setItem('nyumba-theme', theme); } catch (e) { /* private mode */ }
    }
    function initThemeToggle(btn) {
        if (!btn || btn.dataset.themeBound) return;
        btn.dataset.themeBound = '1';
        btn.addEventListener('click', function () {
            setTheme(getTheme() === 'dark' ? 'light' : 'dark');
        });
    }

    /* ------------------------------ Toasts ------------------------------- */
    function createToastStack() {
        var stack = $('.toast-stack');
        if (!stack) {
            stack = document.createElement('div');
            stack.className = 'toast-stack';
            stack.setAttribute('aria-live', 'polite');
            document.body.appendChild(stack);
        }
        function push(opts, typeArg) {
            if (typeof opts === 'string') opts = { title: opts, type: typeArg || 'info' };
            opts = opts || {};
            var el = document.createElement('div');
            el.className = 'toast toast--' + (opts.type || 'info');
            el.setAttribute('role', 'status');
            var title = opts.title || opts.message || 'Notice';
            el.innerHTML = '<span class="toast-title">' + escapeHtml(title) + '</span>' +
                (opts.desc ? '<span class="toast-desc">' + escapeHtml(opts.desc) + '</span>' : '');
            if (opts.type === 'error') el.style.borderLeftColor = 'var(--danger)';
            if (opts.type === 'success') el.style.borderLeftColor = 'var(--ok)';
            stack.appendChild(el);
            var ms = opts.duration != null ? opts.duration : 4200;
            var remove = function () { if (el.parentNode) el.parentNode.removeChild(el); };
            el.addEventListener('click', remove);
            if (ms > 0) setTimeout(remove, ms);
            return { el: el, dismiss: remove };
        }
        return {
            push: push,
            success: function (t, d) { return push({ title: t, desc: d, type: 'success' }); },
            error: function (t, d) { return push({ title: t, desc: d, type: 'error' }); },
            info: function (t, d) { return push({ title: t, desc: d, type: 'info' }); }
        };
    }
    var sharedToast = null;
    function toast(title, desc, type) {
        if (!sharedToast) sharedToast = createToastStack();
        return sharedToast.push({ title: title, desc: desc, type: type || 'info' });
    }

    /* --------------------------- Checkmark SVG --------------------------- */
    function createCheckmarkSvg(opts) {
        opts = opts || {};
        var sizes = { sm: 22, md: 34, lg: 52 };
        var size = sizes[opts.size] || sizes.md;
        var label = opts.label || 'Confirmed';
        var color = opts.color || 'var(--ok)';
        var uid = 'chk' + Math.random().toString(36).slice(2, 8);
        var svg = '<svg class="check-draw' + (opts.playing !== false ? ' is-drawn' : '') + '" width="' + size + '" height="' + size +
            '" viewBox="0 0 52 52" role="img" aria-label="' + escapeHtml(label) + '">' +
            '<circle cx="26" cy="26" r="24" fill="none" stroke="' + color + '" stroke-width="3"/>' +
            '<path fill="none" stroke="' + color + '" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" d="M14 27l8 8 16-17"/>' +
            '</svg>';
        return svg;
    }
    function animateCheckmark(host) {
        if (!host) return;
        var svg = host.querySelector('.check-draw');
        if (svg) requestAnimationFrame(function () { svg.classList.add('is-drawn'); });
    }

    /* --------------------------- Magnetic buttons ------------------------ */
    function initMagneticButtons(root) {
        if (REDUCED || !FINE) return;
        $all('[data-motion="magnetic"]', root || document).forEach(function (el) {
            if (el.dataset.magBound) return;
            el.dataset.magBound = '1';
            var inner = el.querySelector('.m-magnetic-inner, .mag-inner') || el;
            var strength = parseFloat(el.getAttribute('data-mag-strength') || '0.25');
            var innerStrength = parseFloat(el.getAttribute('data-mag-inner') || '0.15');
            el.addEventListener('pointermove', function (ev) {
                var r = el.getBoundingClientRect();
                var dx = ev.clientX - (r.left + r.width / 2);
                var dy = ev.clientY - (r.top + r.height / 2);
                el.style.transform = 'translate(' + (dx * strength * 0.35) + 'px,' + (dy * strength * 0.35) + 'px)';
                if (inner !== el) inner.style.transform = 'translate(' + (dx * innerStrength * 0.35) + 'px,' + (dy * innerStrength * 0.35) + 'px)';
            });
            el.addEventListener('pointerleave', function () {
                el.style.transform = '';
                inner.style.transform = '';
            });
        });
    }

    /* --------------------------- Toggle squash --------------------------- */
    function initToggleSquash(root) {
        $all('[data-motion="toggle-squash"]', root || document).forEach(function (el) {
            if (el.dataset.squashBound) return;
            el.dataset.squashBound = '1';
            el.addEventListener('pointerdown', function () {
                el.classList.add('is-squashing');
                setTimeout(function () { el.classList.remove('is-squashing'); }, 140);
            });
        });
    }

    /* --------------------------- Scroll reveal --------------------------- */
    function initScrollReveal(root) {
        var els = $all('[data-aos], [data-scroll-reveal]', root || document);
        if (!els.length) return;
        if (REDUCED || typeof IntersectionObserver === 'undefined') {
            els.forEach(function (el) { el.classList.add('is-revealed'); });
            return;
        }
        var io = new IntersectionObserver(function (entries) {
            entries.forEach(function (entry) {
                if (entry.isIntersecting) { entry.target.classList.add('is-revealed'); io.unobserve(entry.target); }
            });
        }, { threshold: 0.12, rootMargin: '0px 0px -6% 0px' });
        els.forEach(function (el) { io.observe(el); });
    }

    /* --------------------------- Search expand --------------------------- */
    function initSearchToggles(root) {
        $all('.m-search-expand', root || document).forEach(function (wrap) {
            if (wrap.dataset.searchBound) return;
            wrap.dataset.searchBound = '1';
            var btn = wrap.querySelector('.m-search-icon-btn, .m-search-btn, button');
            var input = wrap.querySelector('.m-search-input');
            var clear = wrap.querySelector('.m-search-clear');
            if (btn) btn.addEventListener('click', function () {
                var open = wrap.classList.toggle('is-open');
                btn.setAttribute('aria-expanded', open ? 'true' : 'false');
                if (open && input) input.focus();
                if (!open) hideResults(wrap);
            });
            if (clear) clear.addEventListener('click', function (ev) {
                ev.preventDefault();
                if (input) { input.value = ''; input.dispatchEvent(new Event('input', { bubbles: true })); input.focus(); }
                hideResults(wrap);
            });
            document.addEventListener('keydown', function (ev) {
                if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'k') {
                    ev.preventDefault();
                    wrap.classList.add('is-open');
                    if (input) input.focus();
                }
            });
        });
    }
    function hideResults(wrap) {
        var res = wrap.querySelector('.m-search-results');
        if (res) { res.classList.remove('is-open'); res.style.display = ''; res.innerHTML = ''; }
    }

    /* --------------------------- Pill tabs ------------------------------- */
    function movePillIndicator(container, activeBtn) {
        var ind = container.querySelector('.m-pill-indicator');
        if (!ind || !activeBtn) return;
        var pad = parseFloat(getComputedStyle(container).paddingLeft) || 0;
        ind.style.width = activeBtn.offsetWidth + 'px';
        ind.style.transform = 'translateX(' + (activeBtn.offsetLeft - pad) + 'px)';
    }
    function initPillTabs(container, onChange) {
        if (!container || container.dataset.pillsBound) return;
        container.dataset.pillsBound = '1';
        var tabs = $all('.m-pill-tab', container);
        function activate(btn, fire) {
            tabs.forEach(function (t) {
                var on = t === btn;
                t.classList.toggle('is-active', on);
                t.setAttribute('aria-selected', on ? 'true' : 'false');
            });
            movePillIndicator(container, btn);
            if (fire && onChange) onChange(btn.getAttribute('data-value'), btn);
        }
        tabs.forEach(function (btn) {
            btn.addEventListener('click', function () { activate(btn, true); });
        });
        var active = container.querySelector('.m-pill-tab.is-active') || tabs[0];
        requestAnimationFrame(function () { movePillIndicator(container, active); });
        window.addEventListener('resize', function () {
            var cur = container.querySelector('.m-pill-tab.is-active');
            if (cur) movePillIndicator(container, cur);
        });
        return { activate: function (value) {
            var btn = tabs.filter(function (t) { return t.getAttribute('data-value') === value; })[0];
            if (btn) activate(btn, true);
        } };
    }

    /* --------------------------- Vertical sliders ------------------------ */
    function paintSlider(input) {
        if (!input) return;
        var wrap = input.closest('.m-vslider');
        var min = parseFloat(input.min || '0'), max = parseFloat(input.max || '100');
        var val = parseFloat(input.value || min);
        var pct = max > min ? ((val - min) / (max - min)) * 100 : 0;
        if (wrap) {
            wrap.style.setProperty('--fill', pct + '%');
            wrap.style.setProperty('--pos', pct + '%');
            var fill = wrap.querySelector('.m-vslider-fill');
            if (fill) fill.style.width = pct + '%';
            var bubble = wrap.querySelector('.m-vslider-bubble');
            if (bubble && input.dataset.bubbleText) bubble.textContent = input.dataset.bubbleText;
        }
    }
    function initVSliders(root, onChange) {
        $all('.m-vslider-input', root || document).forEach(function (input) {
            paintSlider(input);
            if (input.dataset.sliderBound) return;
            input.dataset.sliderBound = '1';
            input.addEventListener('input', function () {
                paintSlider(input);
                if (onChange) onChange(input);
            });
        });
    }
    function bindSlider(input, formatter, onValue) {
        if (!input) return;
        function update() {
            input.dataset.bubbleText = formatter ? formatter(parseFloat(input.value)) : input.value;
            paintSlider(input);
            if (onValue) onValue(parseFloat(input.value));
        }
        input.addEventListener('input', update);
        update();
    }

    /* --------------------------- Hold-to-confirm ------------------------- */
    function initHoldButton(el, onConfirm, durationMs) {
        if (!el || el.dataset.holdBound) return;
        el.dataset.holdBound = '1';
        var duration = durationMs || 1000;
        var fill = el.querySelector('.m-hold-fill');
        var timer = null, start = null, raf = null;
        function setFill(pct) {
            if (fill) { fill.style.transition = 'none'; fill.style.width = pct + '%'; }
        }
        function startHold() {
            if (timer || el.classList.contains('is-confirmed')) return;
            el.classList.add('is-holding');
            start = performance.now();
            if (fill) { fill.style.transition = 'width ' + duration + 'ms linear'; fill.style.width = '100%'; }
            timer = setTimeout(function () {
                timer = null;
                el.classList.remove('is-holding');
                el.classList.add('is-confirmed');
                if (onConfirm) onConfirm(el);
                setTimeout(function () {
                    el.classList.remove('is-confirmed');
                    if (fill) { fill.style.transition = 'none'; fill.style.width = '0'; }
                }, 1400);
            }, duration);
        }
        function cancelHold() {
            if (timer) { clearTimeout(timer); timer = null; }
            el.classList.remove('is-holding');
            if (raf) cancelAnimationFrame(raf);
            if (fill) { fill.style.transition = 'width 0.15s ease'; fill.style.width = '0'; }
        }
        el.addEventListener('pointerdown', function (ev) { ev.preventDefault(); startHold(); });
        el.addEventListener('pointerup', cancelHold);
        el.addEventListener('pointerleave', cancelHold);
        el.addEventListener('pointercancel', cancelHold);
        el.addEventListener('keydown', function (ev) {
            if ((ev.key === 'Enter' || ev.key === ' ') && !ev.repeat) { ev.preventDefault(); startHold(); }
        });
        el.addEventListener('keyup', function (ev) {
            if (ev.key === 'Enter' || ev.key === ' ') cancelHold();
        });
        el.addEventListener('click', function (ev) { ev.preventDefault(); });
    }

    /* ------------------------------ Text decode -------------------------- */
    function decodeText(el, finalText) {
        if (!el) return;
        var text = finalText != null ? finalText : el.textContent;
        if (REDUCED) { el.textContent = text; return; }
        var chars = '!<>-_\\/[]{}—=+*^?#________';
        var frame = 0, total = 14;
        el.classList.add('text-decode', 'is-decoding');
        var iv = setInterval(function () {
            frame++;
            var settled = Math.floor((frame / total) * text.length);
            var out = text.slice(0, settled);
            for (var i = settled; i < text.length; i++) {
                out += text[i] === ' ' ? ' ' : chars[Math.floor(Math.random() * chars.length)];
            }
            el.textContent = out;
            if (frame >= total) { clearInterval(iv); el.textContent = text; el.classList.remove('is-decoding'); }
        }, 36);
    }

    /* ------------------------------ Auto init ---------------------------- */
    function autoInit() {
        initThemeToggle(document.getElementById('themeToggleBtn'));
        initMagneticButtons(document);
        initToggleSquash(document);
        initScrollReveal(document);
        initSearchToggles(document);
        initVSliders(document);
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', autoInit);
    else autoInit();

    window.NyumbaMotion = {
        prefersReducedMotion: REDUCED,
        finePointer: FINE,
        escapeHtml: escapeHtml,
        formatNum: formatNum,
        formatKsh: formatKsh,
        getTheme: getTheme,
        setTheme: setTheme,
        initThemeToggle: initThemeToggle,
        createToastStack: createToastStack,
        toast: toast,
        createCheckmarkSvg: createCheckmarkSvg,
        animateCheckmark: animateCheckmark,
        initMagneticButtons: initMagneticButtons,
        initMagnetic: initMagneticButtons,
        initToggleSquash: initToggleSquash,
        initScrollReveal: initScrollReveal,
        initSearchToggles: initSearchToggles,
        initPillTabs: initPillTabs,
        movePillIndicator: movePillIndicator,
        initVSliders: initVSliders,
        paintSlider: paintSlider,
        bindSlider: bindSlider,
        initHoldButton: initHoldButton,
        decodeText: decodeText
    };
})();
