/* ============================================================================
   Nyumba Motors — Reusable Motion Primitives (All 20 Transitions)
   Pure vanilla JS (classic script, file:// safe). Exposes window.NyumbaMotion.
   ============================================================================ */
(function (global) {
    'use strict';

    const RM_QUERY = global.matchMedia ? global.matchMedia('(prefers-reduced-motion: reduce)') : null;
    const FINE_POINTER_QUERY = global.matchMedia ? global.matchMedia('(hover: hover) and (pointer: fine)') : null;

    function prefersReducedMotion() {
        return !!(RM_QUERY && RM_QUERY.matches);
    }

    function hasFinePointer() {
        return !!(FINE_POINTER_QUERY && FINE_POINTER_QUERY.matches);
    }

    /** Lightweight damped harmonic spring driver (GPU rAF only). */
    function createSpring(initial, stiffness = 420, damping = 32, onUpdate, onRest) {
        let value = initial;
        let velocity = 0;
        let target = initial;
        let rafId = 0;
        let lastTime = 0;

        function tick(now) {
            if (!lastTime) lastTime = now;
            const dt = Math.min((now - lastTime) / 1000, 0.032);
            lastTime = now;

            if (prefersReducedMotion()) {
                value = target;
                velocity = 0;
                onUpdate(value);
                rafId = 0;
                lastTime = 0;
                if (onRest) onRest(value);
                return;
            }

            const force = -stiffness * (value - target);
            const drag = -damping * velocity;
            const accel = force + drag;
            velocity += accel * dt;
            value += velocity * dt;

            if (Math.abs(value - target) < 0.002 && Math.abs(velocity) < 0.002) {
                value = target;
                velocity = 0;
                onUpdate(value);
                rafId = 0;
                lastTime = 0;
                if (onRest) onRest(value);
                return;
            }

            onUpdate(value);
            rafId = requestAnimationFrame(tick);
        }

        return {
            set(nextTarget, immediate = false) {
                target = nextTarget;
                if (immediate || prefersReducedMotion()) {
                    if (rafId) cancelAnimationFrame(rafId);
                    rafId = 0;
                    lastTime = 0;
                    value = target;
                    velocity = 0;
                    onUpdate(value);
                    if (onRest) onRest(value);
                    return;
                }
                if (!rafId) {
                    lastTime = 0;
                    rafId = requestAnimationFrame(tick);
                }
            },
            impulse(vel) {
                velocity += vel;
                if (!rafId && !prefersReducedMotion()) {
                    lastTime = 0;
                    rafId = requestAnimationFrame(tick);
                }
            },
            get() {
                return value;
            },
            stop() {
                if (rafId) cancelAnimationFrame(rafId);
                rafId = 0;
                lastTime = 0;
            }
        };
    }

    function escapeHtml(str) {
        return String(str).replace(/[&<>"']/g, (ch) => ({
            '&': '&amp;',
            '<': '&lt;',
            '>': '&gt;',
            '"': '&quot;',
            "'": '&#39;'
        }[ch]));
    }

    /* ------------------------------------------------------------------------
       #18 CHECKMARK DRAW (reusable helper placed early for #6 reuse)
       ------------------------------------------------------------------------ */
    function createCheckmarkSvg({ size = 'md', playing = false, settled = false, label = 'Confirmed' } = {}) {
        const sizeClass = size === 'lg' ? 'm-check-svg--lg' : size === 'sm' ? 'm-check-svg--sm' : '';
        const stateClass = settled ? 'is-settled' : playing ? 'is-playing' : '';
        return `<svg class="m-check-svg ${sizeClass} ${stateClass}" viewBox="0 0 56 56" role="img" aria-label="${escapeHtml(label)}">
            <circle class="m-check-ring" cx="28" cy="28" r="24"></circle>
            <path class="m-check-tick" d="M17 29.5L24.5 37L39.5 21"></path>
        </svg>`;
    }

    function playCheckmark(svgEl) {
        if (!svgEl) return;
        svgEl.classList.remove('is-playing', 'is-settled');
        void svgEl.getBoundingClientRect();
        if (prefersReducedMotion()) {
            svgEl.classList.add('is-settled');
        } else {
            svgEl.classList.add('is-playing');
        }
    }

    /* ------------------------------------------------------------------------
       #1 TOGGLE SQUASH
       ------------------------------------------------------------------------ */
    function initToggleSquash(root = document) {
        const toggles = root.querySelectorAll('[data-motion="toggle-squash"]');
        toggles.forEach((label) => {
            if (label.dataset.mBound) return;
            label.dataset.mBound = '1';
            const input = label.querySelector('.m-toggle-input');
            const thumb = label.querySelector('.m-toggle-thumb');
            if (!input || !thumb) return;

            label.classList.toggle('is-checked', input.checked);

            input.addEventListener('change', () => {
                const checked = input.checked;
                label.classList.toggle('is-checked', checked);
                thumb.classList.remove('is-squashing-right', 'is-squashing-left');
                if (!prefersReducedMotion()) {
                    void thumb.offsetWidth;
                    thumb.classList.add(checked ? 'is-squashing-right' : 'is-squashing-left');
                }
            });

            thumb.addEventListener('animationend', () => {
                thumb.classList.remove('is-squashing-right', 'is-squashing-left');
            });
        });
    }

    /* ------------------------------------------------------------------------
       #2 HOLD TO CONFIRM
       ~1000ms press-and-hold (mouse, touch, keyboard Space/Enter).
       Early release drains rapidly back to 0% without firing.
       ------------------------------------------------------------------------ */
    function attachHoldToConfirm(btn, {
        duration = 1000,
        drainDuration = 180,
        label,
        holdingLabel = 'Keep holding…',
        confirmedLabel = 'Confirmed',
        onConfirm
    } = {}) {
        if (!btn || btn.dataset.mHoldBound) return;
        btn.dataset.mHoldBound = '1';

        const fill = btn.querySelector('.m-hold-fill');
        const labelEl = btn.querySelector('.m-hold-text');
        const origLabel = label || (labelEl ? labelEl.textContent : btn.textContent.trim());

        let progress = 0;
        let rafId = 0;
        let mode = 'idle'; // 'holding' | 'draining' | 'done' | 'idle'
        let lastTime = 0;
        let activePointerId = null;

        function paint() {
            btn.style.setProperty('--hold-progress', progress.toFixed(4));
            if (fill) fill.style.transform = `scaleX(${progress.toFixed(4)})`;
            btn.setAttribute('aria-valuenow', String(Math.round(progress * 100)));
        }

        function setLabel(text) {
            if (labelEl) labelEl.textContent = text;
        }

        function step(now) {
            if (!lastTime) lastTime = now;
            const dt = Math.min(now - lastTime, 48);
            lastTime = now;

            if (mode === 'holding') {
                progress = Math.min(1, progress + dt / duration);
                paint();
                if (progress >= 1) {
                    mode = 'done';
                    rafId = 0;
                    btn.classList.remove('is-holding');
                    btn.classList.add('is-confirmed');
                    setLabel(confirmedLabel);
                    if (typeof onConfirm === 'function') {
                        onConfirm(btn);
                    }
                    setTimeout(() => {
                        if (!btn.isConnected) return;
                        btn.classList.remove('is-confirmed');
                        progress = 0;
                        paint();
                        setLabel(origLabel);
                        mode = 'idle';
                    }, 900);
                    return;
                }
                rafId = requestAnimationFrame(step);
            } else if (mode === 'draining') {
                progress = Math.max(0, progress - dt / drainDuration);
                paint();
                if (progress <= 0) {
                    mode = 'idle';
                    rafId = 0;
                    setLabel(origLabel);
                    return;
                }
                rafId = requestAnimationFrame(step);
            }
        }

        function startHold() {
            if (mode === 'done' || mode === 'holding') return;
            mode = 'holding';
            lastTime = 0;
            btn.classList.add('is-holding');
            setLabel(holdingLabel);
            if (prefersReducedMotion()) {
                // Still require ~duration hold for safety, crisp bar sweep without scale bounce.
            }
            if (!rafId) rafId = requestAnimationFrame(step);
        }

        function cancelHold() {
            if (mode !== 'holding') return;
            mode = 'draining';
            lastTime = 0;
            btn.classList.remove('is-holding');
            if (!rafId) rafId = requestAnimationFrame(step);
        }

        btn.setAttribute('role', 'button');
        btn.setAttribute('aria-valuemin', '0');
        btn.setAttribute('aria-valuemax', '100');
        btn.setAttribute('aria-valuenow', '0');
        if (!btn.getAttribute('title')) {
            btn.setAttribute('title', 'Press and hold 1 second to confirm');
        }

        btn.addEventListener('pointerdown', (e) => {
            if (e.button !== 0 && e.pointerType === 'mouse') return;
            activePointerId = e.pointerId;
            try { btn.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ }
            startHold();
        });

        const endPointer = (e) => {
            if (activePointerId !== null && e.pointerId !== activePointerId) return;
            activePointerId = null;
            cancelHold();
        };

        btn.addEventListener('pointerup', endPointer);
        btn.addEventListener('pointercancel', endPointer);
        btn.addEventListener('pointerleave', (e) => {
            if (e.pointerType === 'mouse' && mode === 'holding') cancelHold();
        });

        btn.addEventListener('keydown', (e) => {
            if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) {
                e.preventDefault();
                startHold();
            } else if (e.key === 'Escape') {
                cancelHold();
            }
        });

        btn.addEventListener('keyup', (e) => {
            if (e.key === ' ' || e.key === 'Enter') {
                cancelHold();
            }
        });

        btn.addEventListener('blur', cancelHold);
        btn.addEventListener('click', (e) => {
            // Suppress accidental plain clicks — confirmation happens strictly via hold completion.
            e.preventDefault();
        });
    }

    /* ------------------------------------------------------------------------
       #3 MAGNETIC BUTTON
       Fine-pointer cursor tracking with layered inner parallax depth.
       ------------------------------------------------------------------------ */
    function initMagneticButtons(root = document) {
        if (!hasFinePointer()) return;
        const buttons = root.querySelectorAll('[data-motion="magnetic"]');
        buttons.forEach((btn) => {
            if (btn.dataset.mMagBound) return;
            btn.dataset.mMagBound = '1';
            btn.classList.add('m-magnetic');

            const strength = parseFloat(btn.dataset.magStrength || '0.24');
            const innerStrength = parseFloat(btn.dataset.magInner || '0.16');

            const sx = createSpring(0, 380, 26, (v) => btn.style.setProperty('--mag-x', `${v.toFixed(2)}px`));
            const sy = createSpring(0, 380, 26, (v) => btn.style.setProperty('--mag-y', `${v.toFixed(2)}px`));
            const six = createSpring(0, 420, 28, (v) => {
                const liveInner = btn.querySelector('.m-magnetic-inner');
                if (liveInner) liveInner.style.setProperty('--mag-ix', `${v.toFixed(2)}px`);
            });
            const siy = createSpring(0, 420, 28, (v) => {
                const liveInner = btn.querySelector('.m-magnetic-inner');
                if (liveInner) liveInner.style.setProperty('--mag-iy', `${v.toFixed(2)}px`);
            });

            btn.addEventListener('pointermove', (e) => {
                if (prefersReducedMotion() || e.pointerType !== 'mouse') return;
                if (btn.dataset.progState === 'loading') return;
                const rect = btn.getBoundingClientRect();
                const dx = e.clientX - (rect.left + rect.width / 2);
                const dy = e.clientY - (rect.top + rect.height / 2);
                const clampX = Math.max(-18, Math.min(18, dx * strength));
                const clampY = Math.max(-12, Math.min(12, dy * strength));
                sx.set(clampX);
                sy.set(clampY);
                six.set(Math.max(-10, Math.min(10, dx * innerStrength)));
                siy.set(Math.max(-7, Math.min(7, dy * innerStrength)));
            });

            btn.addEventListener('pointerleave', () => {
                sx.set(0);
                sy.set(0);
                six.set(0);
                siy.set(0);
            });
        });
    }

    /* ------------------------------------------------------------------------
       #4 TAP PILL GLIDE
       Lead-lag stretching active pill using GPU translateX + scaleX.
       Handles dynamic widths and ResizeObserver updates.
       ------------------------------------------------------------------------ */
    function initPillTabs(container, onChange) {
        if (!container || container.dataset.mPillBound) return null;
        container.dataset.mPillBound = '1';

        const indicator = container.querySelector('.m-pill-indicator');
        const tabs = Array.from(container.querySelectorAll('.m-pill-tab'));
        if (!indicator || !tabs.length) return null;

        let activeIndex = Math.max(0, tabs.findIndex((t) => t.classList.contains('is-active') || t.getAttribute('aria-selected') === 'true'));
        let leftEdge = 0;
        let rightEdge = 0;

        function applyEdges() {
            const w = Math.max(1, rightEdge - leftEdge);
            indicator.style.transform = `translate3d(${leftEdge.toFixed(2)}px, 0, 0) scaleX(${w.toFixed(2)})`;
        }

        const leadSpring = createSpring(0, 560, 38, (v) => {
            leftEdge = v;
            applyEdges();
        });
        const trailSpring = createSpring(0, 320, 30, (v) => {
            rightEdge = v;
            applyEdges();
        });

        function measure(tab) {
            return { left: tab.offsetLeft, right: tab.offsetLeft + tab.offsetWidth };
        }

        function moveTo(index, immediate = false) {
            activeIndex = index;
            const tab = tabs[index];
            if (!tab) return;
            const { left, right } = measure(tab);
            const movingRight = left >= leftEdge;

            tabs.forEach((t, i) => {
                const active = i === index;
                t.classList.toggle('is-active', active);
                t.setAttribute('aria-selected', String(active));
                t.setAttribute('tabindex', active ? '0' : '-1');
            });

            if (immediate || prefersReducedMotion()) {
                leadSpring.set(left, true);
                trailSpring.set(right, true);
                return;
            }

            // Lead edge runs ahead with higher stiffness/fast response; trailing edge catches up.
            if (movingRight) {
                trailSpring.set(right); // right advances first
                setTimeout(() => leadSpring.set(left), 52);
            } else {
                leadSpring.set(left); // left advances first
                setTimeout(() => trailSpring.set(right), 52);
            }
        }

        // Initial snap
        moveTo(activeIndex, true);

        tabs.forEach((tab, idx) => {
            tab.addEventListener('click', () => {
                if (idx === activeIndex) return;
                moveTo(idx, false);
                if (typeof onChange === 'function') {
                    onChange(tab.dataset.value || tab.textContent.trim(), tab, idx);
                }
            });

            tab.addEventListener('keydown', (e) => {
                let nextIdx = null;
                if (e.key === 'ArrowRight') nextIdx = (idx + 1) % tabs.length;
                else if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + tabs.length) % tabs.length;
                else if (e.key === 'Home') nextIdx = 0;
                else if (e.key === 'End') nextIdx = tabs.length - 1;
                if (nextIdx !== null) {
                    e.preventDefault();
                    tabs[nextIdx].focus();
                    moveTo(nextIdx, false);
                    if (typeof onChange === 'function') {
                        onChange(tabs[nextIdx].dataset.value || tabs[nextIdx].textContent.trim(), tabs[nextIdx], nextIdx);
                    }
                }
            });
        });

        const refresh = () => moveTo(activeIndex, true);
        if (global.ResizeObserver) {
            const ro = new ResizeObserver(refresh);
            ro.observe(container);
            tabs.forEach((t) => ro.observe(t));
        } else {
            global.addEventListener('resize', refresh);
        }

        return {
            setValue(val, silent = true) {
                const idx = tabs.findIndex((t) => t.dataset.value === val);
                if (idx >= 0) {
                    moveTo(idx, false);
                    if (!silent && typeof onChange === 'function') onChange(val, tabs[idx], idx);
                }
            },
            refresh
        };
    }

    /* ------------------------------------------------------------------------
       #5 SKELETON HANDOFF
       Matches final element geometry exactly; shimmer overlay wipes right to
       reveal real loaded DOM with zero CLS.
       ------------------------------------------------------------------------ */
    function buildSkeletonMarkup(kind = 'card') {
        if (kind === 'part-card') {
            return `
                <div class="m-skel-bar" style="height:164px;border-radius:10px 10px 0 0;"></div>
                <div style="padding:18px;display:flex;flex-direction:column;gap:10px;flex:1;">
                    <div class="m-skel-bar" style="height:12px;width:36%;"></div>
                    <div class="m-skel-bar" style="height:20px;width:82%;"></div>
                    <div class="m-skel-bar" style="height:14px;width:54%;"></div>
                    <div style="display:flex;justify-content:space-between;align-items:center;margin-top:auto;padding-top:10px;">
                        <div class="m-skel-bar" style="height:24px;width:40%;"></div>
                        <div class="m-skel-bar" style="height:36px;width:42%;border-radius:8px;"></div>
                    </div>
                </div>`;
        }
        if (kind === 'fitment-row') {
            return `
                <div style="padding:16px;display:flex;gap:14px;align-items:center;height:100%;">
                    <div class="m-skel-bar" style="width:58px;height:58px;border-radius:10px;flex-shrink:0;"></div>
                    <div style="flex:1;display:flex;flex-direction:column;gap:8px;">
                        <div class="m-skel-bar" style="height:16px;width:68%;"></div>
                        <div class="m-skel-bar" style="height:12px;width:46%;"></div>
                    </div>
                    <div class="m-skel-bar" style="width:74px;height:28px;border-radius:999px;"></div>
                </div>`;
        }
        if (kind === 'drawer') {
            return `
                <div style="padding:20px;display:flex;flex-direction:column;gap:16px;">
                    <div class="m-skel-bar" style="height:24px;width:55%;"></div>
                    <div class="m-skel-bar" style="height:120px;width:100%;border-radius:10px;"></div>
                    <div class="m-skel-bar" style="height:16px;width:88%;"></div>
                    <div class="m-skel-bar" style="height:16px;width:72%;"></div>
                    <div class="m-skel-bar" style="height:64px;width:100%;border-radius:10px;"></div>
                </div>`;
        }
        return `
            <div class="m-skel-bar" style="height:220px;border-radius:12px 12px 0 0;"></div>
            <div style="padding:25px;display:flex;flex-direction:column;gap:14px;flex:1;">
                <div style="display:flex;justify-content:space-between;gap:12px;">
                    <div class="m-skel-bar" style="height:22px;width:58%;"></div>
                    <div class="m-skel-bar" style="height:22px;width:30%;"></div>
                </div>
                <div class="m-skel-bar" style="height:72px;border-radius:8px;"></div>
                <div class="m-skel-bar" style="height:14px;width:92%;"></div>
                <div class="m-skel-bar" style="height:14px;width:68%;"></div>
                <div class="m-skel-bar" style="height:42px;border-radius:8px;margin-top:auto;"></div>
            </div>`;
    }

    function applySkeletonHandoff(hostEl, kind = 'card', holdMs = 340) {
        if (!hostEl) return;
        hostEl.classList.add('m-skel-host');

        // Wrap real children once so clip-path reveals real content cleanly.
        let real = hostEl.querySelector(':scope > .m-skel-real');
        if (!real) {
            real = document.createElement('div');
            real.className = 'm-skel-real';
            while (hostEl.firstChild) real.appendChild(hostEl.firstChild);
            hostEl.appendChild(real);
        }

        const oldOverlay = hostEl.querySelector(':scope > .m-skel-overlay');
        const oldBeam = hostEl.querySelector(':scope > .m-skel-edge-beam');
        if (oldOverlay) oldOverlay.remove();
        if (oldBeam) oldBeam.remove();

        const overlay = document.createElement('div');
        overlay.className = 'm-skel-overlay';
        overlay.setAttribute('aria-hidden', 'true');
        overlay.innerHTML = buildSkeletonMarkup(kind);

        const beam = document.createElement('div');
        beam.className = 'm-skel-edge-beam';
        beam.setAttribute('aria-hidden', 'true');

        hostEl.appendChild(overlay);
        hostEl.appendChild(beam);
        hostEl.classList.remove('is-revealing');

        const startReveal = () => {
            if (!hostEl.isConnected) return;
            hostEl.classList.add('is-revealing');
            setTimeout(() => {
                overlay.remove();
                beam.remove();
                hostEl.classList.remove('is-revealing');
            }, prefersReducedMotion() ? 180 : 560);
        };

        if (holdMs <= 0) requestAnimationFrame(startReveal);
        else setTimeout(startReveal, holdMs);
    }

    /* ------------------------------------------------------------------------
       #6 BUTTON TO PROGRESS
       Morphs button into horizontal progress bar with live 0%–100%, disables
       double-clicks, plays #18 checkmark in done state, then morphs back.
       ------------------------------------------------------------------------ */
    function initProgressButton(btn, { doneText = 'Done', resetDelay = 1600 } = {}) {
        if (!btn || btn.dataset.mProgBound) return null;
        btn.dataset.mProgBound = '1';
        btn.classList.add('m-prog-btn');
        btn.dataset.progState = 'idle';

        const innerHtml = btn.innerHTML;
        btn.innerHTML = `
            <span class="m-prog-label-layer">${innerHtml}</span>
            <span class="m-prog-bar-layer" aria-hidden="true">
                <span class="m-prog-track"><span class="m-prog-fill"></span></span>
                <span class="m-prog-pct">0%</span>
            </span>
            <span class="m-prog-done-layer" aria-hidden="true">
                ${createCheckmarkSvg({ size: 'sm', label: doneText })}
                <span class="m-prog-done-text">${escapeHtml(doneText)}</span>
            </span>`;

        const fillEl = btn.querySelector('.m-prog-fill');
        const pctEl = btn.querySelector('.m-prog-pct');
        const checkEl = btn.querySelector('.m-check-svg');
        const doneTextEl = btn.querySelector('.m-prog-done-text');

        let running = false;
        let resetTimer = 0;

        function setProgress(pct) {
            const clamped = Math.max(0, Math.min(100, Math.round(pct)));
            fillEl.style.setProperty('--prog-ratio', (clamped / 100).toFixed(4));
            fillEl.style.transform = `scaleX(${(clamped / 100).toFixed(4)})`;
            pctEl.textContent = `${clamped}%`;
        }

        function start(taskFn, opts = {}) {
            if (running) return Promise.resolve(false);
            clearTimeout(resetTimer);
            running = true;
            btn.disabled = true;
            btn.dataset.progState = 'loading';
            btn.setAttribute('aria-busy', 'true');
            setProgress(0);
            if (opts.doneText && doneTextEl) doneTextEl.textContent = opts.doneText;

            const finish = (ok = true) => {
                if (!ok) {
                    running = false;
                    btn.disabled = false;
                    btn.dataset.progState = 'idle';
                    btn.removeAttribute('aria-busy');
                    setProgress(0);
                    return false;
                }
                setProgress(100);
                setTimeout(() => {
                    btn.dataset.progState = 'done';
                    btn.removeAttribute('aria-busy');
                    playCheckmark(checkEl);
                    resetTimer = setTimeout(() => {
                        btn.dataset.progState = 'idle';
                        btn.disabled = false;
                        running = false;
                        setProgress(0);
                    }, opts.resetDelay || resetDelay);
                }, 140);
                return true;
            };

            if (typeof taskFn === 'function') {
                return Promise.resolve(taskFn(setProgress)).then((res) => finish(res !== false), () => finish(false));
            }

            // Smooth stepped progress fallback when no real progress callback is provided.
            return new Promise((resolve) => {
                let pct = 0;
                const steps = [18, 37, 61, 82, 94, 100];
                let i = 0;
                const tick = () => {
                    pct = steps[i++];
                    setProgress(pct);
                    if (pct >= 100) {
                        finish(true);
                        resolve(true);
                    } else {
                        setTimeout(tick, 115 + Math.random() * 95);
                    }
                };
                setTimeout(tick, 90);
            });
        }

        return { start, setProgress, isRunning: () => running };
    }

    /* ------------------------------------------------------------------------
       #7 ORIGIN AWARE MENU
       Computes transform-origin from exact clicked trigger edge/corner,
       auto-flips near viewport edges. Full keyboard navigation + Escape.
       ------------------------------------------------------------------------ */
    let activeMenu = null;
    let activeMenuTrigger = null;

    function closeOriginMenu(restoreFocus = false) {
        if (!activeMenu) return;
        const menu = activeMenu;
        const trigger = activeMenuTrigger;
        menu.classList.remove('is-open');
        if (trigger) {
            trigger.setAttribute('aria-expanded', 'false');
            if (restoreFocus && typeof trigger.focus === 'function') trigger.focus();
        }
        setTimeout(() => menu.remove(), 220);
        activeMenu = null;
        activeMenuTrigger = null;
    }

    document.addEventListener('pointerdown', (e) => {
        if (!activeMenu) return;
        if (!activeMenu.contains(e.target) && (!activeMenuTrigger || !activeMenuTrigger.contains(e.target))) {
            closeOriginMenu(false);
        }
    });

    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && activeMenu) {
            e.preventDefault();
            closeOriginMenu(true);
        }
    });

    global.addEventListener('scroll', () => {
        if (activeMenu) closeOriginMenu(false);
    }, { passive: true });

    function openOriginMenu(trigger, items, { align = 'end', onSelect } = {}) {
        if (!trigger) return;
        if (activeMenuTrigger === trigger) {
            closeOriginMenu(true);
            return;
        }
        closeOriginMenu(false);

        const menu = document.createElement('div');
        menu.className = 'm-origin-menu';
        menu.setAttribute('role', 'menu');

        items.forEach((item) => {
            if (item.separator) {
                const sep = document.createElement('div');
                sep.className = 'm-menu-sep';
                sep.setAttribute('role', 'separator');
                menu.appendChild(sep);
                return;
            }
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'm-menu-item' + (item.danger ? ' is-danger' : '') + (item.selected ? ' is-selected' : '');
            btn.setAttribute('role', 'menuitem');
            btn.innerHTML = `${item.icon ? `<i class="${escapeHtml(item.icon)}"></i>` : ''}<span>${escapeHtml(item.label)}</span>`;
            btn.addEventListener('click', () => {
                closeOriginMenu(true);
                if (typeof item.onClick === 'function') item.onClick();
                if (typeof onSelect === 'function') onSelect(item);
            });
            menu.appendChild(btn);
        });

        document.body.appendChild(menu);

        // Measure and auto-flip near viewport boundaries.
        const tRect = trigger.getBoundingClientRect();
        const mRect = menu.getBoundingClientRect();
        const pad = 10;

        let left = align === 'start' ? tRect.left : tRect.right - mRect.width;
        let originX = align === 'start' ? 0 : mRect.width;

        if (left < pad) {
            left = pad;
            originX = Math.max(0, Math.min(mRect.width, tRect.left + tRect.width / 2 - left));
        } else if (left + mRect.width > global.innerWidth - pad) {
            left = global.innerWidth - mRect.width - pad;
            originX = Math.max(0, Math.min(mRect.width, tRect.left + tRect.width / 2 - left));
        } else {
            originX = Math.max(0, Math.min(mRect.width, tRect.left + tRect.width / 2 - left));
        }

        const spaceBelow = global.innerHeight - tRect.bottom - pad;
        let top;
        let originY;
        if (spaceBelow >= mRect.height || spaceBelow >= tRect.top) {
            top = Math.min(global.innerHeight - mRect.height - pad, tRect.bottom + 8);
            originY = 0;
        } else {
            top = Math.max(pad, tRect.top - mRect.height - 8);
            originY = mRect.height;
        }

        menu.style.left = `${left}px`;
        menu.style.top = `${top}px`;
        menu.style.transformOrigin = `${originX.toFixed(1)}px ${originY.toFixed(1)}px`;

        trigger.setAttribute('aria-expanded', 'true');
        activeMenu = menu;
        activeMenuTrigger = trigger;

        requestAnimationFrame(() => {
            menu.classList.add('is-open');
        });

        // Arrow-key menu navigation
        menu.addEventListener('keydown', (e) => {
            const focusables = Array.from(menu.querySelectorAll('.m-menu-item'));
            const cur = focusables.indexOf(document.activeElement);
            if (e.key === 'ArrowDown') {
                e.preventDefault();
                focusables[(cur + 1) % focusables.length]?.focus();
            } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                focusables[(cur - 1 + focusables.length) % focusables.length]?.focus();
            }
        });
    }

    /** Upgrade a native <select> into an origin-aware menu trigger while keeping the select synced. */
    function upgradeSelectToOriginMenu(selectEl, { align = 'start', prefix = '' } = {}) {
        if (!selectEl || selectEl.dataset.mSelectUpgraded) return;
        selectEl.dataset.mSelectUpgraded = '1';

        const trigger = document.createElement('button');
        trigger.type = 'button';
        trigger.className = 'm-select-trigger';
        trigger.setAttribute('aria-haspopup', 'menu');
        trigger.setAttribute('aria-expanded', 'false');

        function syncLabel() {
            const opt = selectEl.options[selectEl.selectedIndex];
            const text = opt ? opt.textContent : '';
            trigger.innerHTML = `<span class="m-select-text">${escapeHtml(prefix + text)}</span><i class="fas fa-chevron-down m-select-chevron" aria-hidden="true"></i>`;
        }

        syncLabel();
        selectEl.style.display = 'none';
        selectEl.parentNode.insertBefore(trigger, selectEl.nextSibling);

        trigger.addEventListener('click', () => {
            const items = Array.from(selectEl.options).map((opt) => ({
                label: opt.textContent,
                value: opt.value,
                selected: opt.value === selectEl.value,
                onClick: () => {
                    if (selectEl.value !== opt.value) {
                        selectEl.value = opt.value;
                        syncLabel();
                        selectEl.dispatchEvent(new Event('change', { bubbles: true }));
                    }
                }
            }));
            openOriginMenu(trigger, items, { align });
        });

        selectEl.addEventListener('change', syncLabel);
        return { syncLabel, trigger };
    }

    /* ------------------------------------------------------------------------
       #8 SEARCH EXPAND
       Unrolls compact circle into pill input, slides icon, shows clear + Cmd/Ctrl+K.
       Collapses cleanly on Escape or outside blur when empty.
       ------------------------------------------------------------------------ */
    function initSearchExpand(rootEl, { onQuery } = {}) {
        if (!rootEl || rootEl.dataset.mSearchBound) return null;
        rootEl.dataset.mSearchBound = '1';

        const shell = rootEl.querySelector('.m-search-shell');
        const iconBtn = rootEl.querySelector('.m-search-icon-btn');
        const input = rootEl.querySelector('.m-search-input');
        const clearBtn = rootEl.querySelector('.m-search-clear');
        const resultsEl = rootEl.querySelector('.m-search-results');
        const kbdEl = rootEl.querySelector('.m-search-kbd');

        if (kbdEl) {
            const isMac = /Mac|iPod|iPhone|iPad/.test(navigator.platform || '');
            kbdEl.textContent = isMac ? '⌘K' : 'Ctrl+K';
        }

        function open() {
            rootEl.classList.add('is-open');
            iconBtn.setAttribute('aria-expanded', 'true');
            setTimeout(() => input.focus(), 60);
        }

        function close(forceClear = false) {
            if (forceClear) {
                input.value = '';
                clearBtn?.classList.remove('is-visible');
                resultsEl?.classList.remove('is-open');
            }
            if (!input.value.trim()) {
                rootEl.classList.remove('is-open');
                iconBtn.setAttribute('aria-expanded', 'false');
            }
            resultsEl?.classList.remove('is-open');
        }

        iconBtn.addEventListener('click', () => {
            if (!rootEl.classList.contains('is-open')) open();
            else input.focus();
        });

        shell.addEventListener('click', (e) => {
            if (!rootEl.classList.contains('is-open') && e.target !== clearBtn) open();
        });

        input.addEventListener('input', () => {
            const q = input.value;
            clearBtn?.classList.toggle('is-visible', q.length > 0);
            if (typeof onQuery === 'function') onQuery(q, resultsEl);
        });

        input.addEventListener('focus', () => {
            if (input.value.trim() && typeof onQuery === 'function') {
                onQuery(input.value, resultsEl);
            }
        });

        input.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                e.preventDefault();
                if (input.value.trim()) {
                    input.value = '';
                    clearBtn?.classList.remove('is-visible');
                    if (typeof onQuery === 'function') onQuery('', resultsEl);
                }
                close(true);
                iconBtn.focus();
            }
        });

        clearBtn?.addEventListener('click', (e) => {
            e.stopPropagation();
            input.value = '';
            clearBtn.classList.remove('is-visible');
            if (typeof onQuery === 'function') onQuery('', resultsEl);
            input.focus();
        });

        document.addEventListener('pointerdown', (e) => {
            if (!rootEl.contains(e.target)) {
                close(false);
            }
        });

        document.addEventListener('keydown', (e) => {
            if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
                e.preventDefault();
                open();
            }
        });

        return { open, close };
    }

    /* ------------------------------------------------------------------------
       #9 VELOCITY TILT SLIDER
       Floating value bubble tracks drag velocity (dx/dt), tilts opposite
       drag direction (clamped ±15°), spring-settles upright to 0°.
       ------------------------------------------------------------------------ */
    function initVelocitySlider(wrapper, { formatValue = (v) => String(v), onChange } = {}) {
        if (!wrapper || wrapper.dataset.mVsliderBound) return null;
        wrapper.dataset.mVsliderBound = '1';

        const input = wrapper.querySelector('.m-vslider-input');
        const bubble = wrapper.querySelector('.m-vslider-bubble');
        const fill = wrapper.querySelector('.m-vslider-fill');
        const track = wrapper.querySelector('.m-vslider-track');
        if (!input || !bubble || !fill || !track) return null;

        let lastClientX = null;
        let lastTime = 0;
        let settleTimer = 0;

        const tiltSpring = createSpring(0, 320, 22, (deg) => {
            bubble.style.setProperty('--bubble-tilt', `${deg.toFixed(2)}deg`);
        });

        function updatePosition() {
            const min = parseFloat(input.min || '0');
            const max = parseFloat(input.max || '100');
            const val = parseFloat(input.value || '0');
            const ratio = max > min ? (val - min) / (max - min) : 0;
            const thumbRadius = 9;
            const w = track.offsetWidth || 200;
            const x = thumbRadius + ratio * Math.max(0, w - thumbRadius * 2);

            bubble.style.setProperty('--bubble-x', `${x.toFixed(2)}px`);
            fill.style.setProperty('--slider-ratio', ratio.toFixed(4));
            fill.style.transform = `scaleX(${ratio.toFixed(4)})`;
            bubble.textContent = formatValue(val);
            return { x, val };
        }

        function onInput() {
            const { x, val } = updatePosition();
            const now = performance.now();
            if (!prefersReducedMotion() && lastClientX !== null && lastTime > 0) {
                const dt = Math.max(8, now - lastTime);
                const vel = (x - lastClientX) / dt; // px/ms
                const targetTilt = Math.max(-15, Math.min(15, -vel * 18));
                tiltSpring.set(targetTilt);
            }
            lastClientX = x;
            lastTime = now;
            clearTimeout(settleTimer);
            settleTimer = setTimeout(() => {
                tiltSpring.set(0);
                lastClientX = null;
            }, 90);
            if (typeof onChange === 'function') onChange(val);
        }

        input.addEventListener('input', onInput);
        input.addEventListener('pointerup', () => tiltSpring.set(0));
        input.addEventListener('blur', () => tiltSpring.set(0));

        updatePosition();
        if (global.ResizeObserver) {
            new ResizeObserver(updatePosition).observe(track);
        } else {
            global.addEventListener('resize', updatePosition);
        }

        return { update: updatePosition, getValue: () => parseFloat(input.value) };
    }

    /* ------------------------------------------------------------------------
       #10 LIQUID HEART
       SVG-clipped liquid fill rising bottom-to-top with sloshing wave.
       ------------------------------------------------------------------------ */
    let heartClipSeq = 0;

    function renderLiquidHeart(liked = false, label = 'Save to shortlist') {
        const clipId = `nyumba-heart-clip-${++heartClipSeq}`;
        const y = liked ? 1 : 25;
        return `<button type="button" class="m-heart-btn ${liked ? 'is-liked' : ''}" aria-pressed="${liked}" aria-label="${escapeHtml(label)}" data-heart-btn>
            <svg class="m-heart-svg" viewBox="0 0 24 24" aria-hidden="true">
                <defs>
                    <clipPath id="${clipId}">
                        <path d="M12 20.6C12 20.6 3.2 14.9 3.2 8.9C3.2 6.0 5.4 3.8 8.2 3.8C9.9 3.8 11.4 4.7 12 6.1C12.6 4.7 14.1 3.8 15.8 3.8C18.6 3.8 20.8 6.0 20.8 8.9C20.8 14.9 12 20.6 12 20.6Z"/>
                    </clipPath>
                </defs>
                <g clip-path="url(#${clipId})">
                    <g class="m-heart-liquid-group" style="--liquid-y:${y}px;">
                        <path class="m-heart-wave" d="M-12 4 Q -6 0 0 4 T 12 4 T 24 4 T 36 4 L 36 30 L -12 30 Z"></path>
                    </g>
                </g>
                <path class="m-heart-outline" d="M12 20.6C12 20.6 3.2 14.9 3.2 8.9C3.2 6.0 5.4 3.8 8.2 3.8C9.9 3.8 11.4 4.7 12 6.1C12.6 4.7 14.1 3.8 15.8 3.8C18.6 3.8 20.8 6.0 20.8 8.9C20.8 14.9 12 20.6 12 20.6Z"></path>
            </svg>
        </button>`;
    }

    function setHeartState(btn, liked, animate = true) {
        if (!btn) return;
        const liquid = btn.querySelector('.m-heart-liquid-group');
        btn.classList.toggle('is-liked', liked);
        btn.setAttribute('aria-pressed', String(liked));
        if (liquid) {
            liquid.style.setProperty('--liquid-y', liked ? '1px' : '25px');
        }
        if (animate && !prefersReducedMotion()) {
            btn.classList.remove('is-pulsing', 'is-sloshing');
            void btn.offsetWidth;
            btn.classList.add('is-pulsing', 'is-sloshing');
            setTimeout(() => btn.classList.remove('is-pulsing', 'is-sloshing'), 880);
        }
    }

    /* ------------------------------------------------------------------------
       #11 DARK MODE WIPE
       Origin-centered radial clip-path via View Transitions API with smooth
       persisted fallback.
       ------------------------------------------------------------------------ */
    function initThemeToggle(btn, { storageKey = 'nyumba-theme', onToggle } = {}) {
        if (!btn || btn.dataset.mThemeBound) return;
        btn.dataset.mThemeBound = '1';

        function applyTheme(next) {
            document.documentElement.setAttribute('data-theme', next);
            try { localStorage.setItem(storageKey, next); } catch (_) { /* ignore */ }
            btn.setAttribute('aria-label', next === 'dark' ? 'Switch to light mode' : 'Switch to dark mode');
            btn.setAttribute('title', next === 'dark' ? 'Switch to light mode' : 'Switch to dark mode');
            if (typeof onToggle === 'function') onToggle(next);
        }

        const current = document.documentElement.getAttribute('data-theme') || 'dark';
        btn.setAttribute('aria-label', current === 'dark' ? 'Switch to light mode' : 'Switch to dark mode');

        btn.addEventListener('click', (e) => {
            const cur = document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
            const next = cur === 'dark' ? 'light' : 'dark';
            const rect = btn.getBoundingClientRect();
            const x = e.clientX || rect.left + rect.width / 2;
            const y = e.clientY || rect.top + rect.height / 2;
            const maxRadius = Math.hypot(
                Math.max(x, global.innerWidth - x),
                Math.max(y, global.innerHeight - y)
            );

            if (prefersReducedMotion()) {
                applyTheme(next);
                return;
            }

            if (typeof document.startViewTransition === 'function') {
                const transition = document.startViewTransition(() => {
                    applyTheme(next);
                });
                transition.ready.then(() => {
                    document.documentElement.animate(
                        {
                            clipPath: [
                                `circle(0px at ${x}px ${y}px)`,
                                `circle(${maxRadius}px at ${x}px ${y}px)`
                            ]
                        },
                        {
                            duration: 520,
                            easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
                            pseudoElement: '::view-transition-new(root)'
                        }
                    );
                }).catch(() => {});
            } else {
                // Fallback organic expanding radial tint wash
                const overlay = document.createElement('div');
                overlay.className = 'm-theme-fallback-wipe';
                overlay.style.background = next === 'light' ? '#f4f5f8' : '#0a0a0f';
                overlay.style.clipPath = `circle(0px at ${x}px ${y}px)`;
                document.body.appendChild(overlay);
                const anim = overlay.animate(
                    [
                        { clipPath: `circle(0px at ${x}px ${y}px)`, opacity: 0.9 },
                        { clipPath: `circle(${maxRadius}px at ${x}px ${y}px)`, opacity: 0 }
                    ],
                    { duration: 480, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'forwards' }
                );
                setTimeout(() => applyTheme(next), 120);
                anim.onfinish = () => overlay.remove();
            }
        });
    }

    /* ------------------------------------------------------------------------
       #12 NUMBER ODOMETER
       Independent vertically rolling digit columns, handles currency, commas,
       and changing digit counts cleanly.
       ------------------------------------------------------------------------ */
    function renderOdometer(el, formattedString) {
        if (!el) return;
        const target = String(formattedString);
        const prev = el.dataset.odoValue;
        el.dataset.odoValue = target;
        el.classList.add('m-odometer', 'tabular-nums');
        el.setAttribute('aria-label', target);

        // Rebuild column structure only when shape (digits vs separators) changes.
        const shape = target.replace(/\d/g, '#');
        const prevShape = el.dataset.odoShape;
        if (prevShape !== shape || !el.firstChild) {
            el.dataset.odoShape = shape;
            el.innerHTML = '';
            const frag = document.createDocumentFragment();
            for (let i = 0; i < target.length; i++) {
                const ch = target[i];
                if (/\d/.test(ch)) {
                    const col = document.createElement('span');
                    col.className = 'm-odo-col';
                    col.setAttribute('aria-hidden', 'true');
                    const strip = document.createElement('span');
                    strip.className = 'm-odo-strip';
                    const startDigit = prev ? (prev[i] && /\d/.test(prev[i]) ? Number(prev[i]) : 0) : Number(ch);
                    for (let d = 0; d <= 9; d++) {
                        const cell = document.createElement('span');
                        cell.textContent = String(d);
                        strip.appendChild(cell);
                    }
                    strip.style.setProperty('--odo-digit', String(startDigit));
                    strip.style.transform = `translateY(${startDigit * -1.15}em)`;
                    col.appendChild(strip);
                    frag.appendChild(col);
                } else {
                    const st = document.createElement('span');
                    st.className = 'm-odo-static';
                    st.setAttribute('aria-hidden', 'true');
                    st.textContent = ch;
                    frag.appendChild(st);
                }
            }
            el.appendChild(frag);
        }

        requestAnimationFrame(() => {
            const strips = el.querySelectorAll('.m-odo-strip');
            const digits = target.replace(/\D/g, '');
            strips.forEach((strip, idx) => {
                const d = Number(digits[idx] || 0);
                strip.style.setProperty('--odo-digit', String(d));
                strip.style.transform = `translateY(${d * -1.15}em)`;
            });
        });
    }

    /* ------------------------------------------------------------------------
       #13 TEXT DECODE
       Short codes / headings scramble briefly with accent-tinted glyphs
       then lock crisply left-to-right (~350–600ms max).
       ------------------------------------------------------------------------ */
    const DECODE_GLYPHS = 'ABCDEFGHJKLMNPQRSTUVWXYZ0123456789#-';

    function textDecode(el, finalText, { duration = 460 } = {}) {
        if (!el) return;
        const target = String(finalText);
        if (el._decodeRaf) cancelAnimationFrame(el._decodeRaf);

        if (prefersReducedMotion()) {
            el.textContent = target;
            return;
        }

        const start = performance.now();
        const capped = Math.max(260, Math.min(600, duration));

        function frame(now) {
            const t = Math.min(1, (now - start) / capped);
            const lockedCount = Math.floor(t * target.length);
            let html = '';
            for (let i = 0; i < target.length; i++) {
                const ch = target[i];
                if (ch === ' ' || ch === '\n') {
                    html += ch;
                } else if (i < lockedCount || t >= 1) {
                    html += escapeHtml(ch);
                } else {
                    const glyph = DECODE_GLYPHS[(Math.floor(now / 36) + i * 7) % DECODE_GLYPHS.length];
                    html += `<span class="m-decode-glyph">${glyph}</span>`;
                }
            }
            el.innerHTML = html;
            if (t < 1) {
                el._decodeRaf = requestAnimationFrame(frame);
            } else {
                el.textContent = target;
                el._decodeRaf = 0;
            }
        }

        el._decodeRaf = requestAnimationFrame(frame);
    }

    /* ------------------------------------------------------------------------
       #14 DRAG LIFT
       6-dot grip handle pointer drag + smooth sibling reflow + keyboard reorder.
       ------------------------------------------------------------------------ */
    function initDragList(listEl, { onReorder } = {}) {
        if (!listEl || listEl.dataset.mDragBound) return;
        listEl.dataset.mDragBound = '1';

        const liveRegion = document.createElement('div');
        liveRegion.className = 'sr-only';
        liveRegion.setAttribute('aria-live', 'polite');
        listEl.parentNode?.insertBefore(liveRegion, listEl.nextSibling);

        function announce(msg) {
            liveRegion.textContent = '';
            setTimeout(() => { liveRegion.textContent = msg; }, 20);
        }

        function items() {
            return Array.from(listEl.querySelectorAll(':scope > .m-drag-item'));
        }

        function commitOrder(draggedEl, newIndex) {
            const list = items();
            const oldIndex = list.indexOf(draggedEl);
            if (oldIndex < 0 || newIndex < 0 || newIndex === oldIndex) return;

            const ref = list[newIndex];
            if (newIndex > oldIndex) listEl.insertBefore(draggedEl, ref.nextSibling);
            else listEl.insertBefore(draggedEl, ref);

            const orderedIds = items().map((el) => el.dataset.id);
            if (typeof onReorder === 'function') onReorder(orderedIds, oldIndex, newIndex);
        }

        function clearOffsets() {
            items().forEach((el) => {
                el.style.transform = '';
                el.style.removeProperty('--drag-y');
                el.classList.remove('is-dragging');
            });
        }

        listEl.addEventListener('pointerdown', (e) => {
            const handle = e.target.closest('.m-drag-handle');
            if (!handle || !listEl.contains(handle)) return;
            if (e.button !== 0 && e.pointerType === 'mouse') return;

            const item = handle.closest('.m-drag-item');
            if (!item) return;

            e.preventDefault();
            const all = items();
            const startIndex = all.indexOf(item);
            const rects = all.map((el) => el.getBoundingClientRect());
            const stepHeight = rects[startIndex].height + (parseFloat(getComputedStyle(listEl).rowGap || getComputedStyle(listEl).gap) || 10);
            const startY = e.clientY;
            let targetIndex = startIndex;

            item.classList.add('is-dragging');
            try { handle.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ }

            function onMove(ev) {
                const dy = ev.clientY - startY;
                item.style.setProperty('--drag-y', `${dy.toFixed(1)}px`);
                item.style.transform = `translate3d(0, ${dy.toFixed(1)}px, 0) scale(1.022)`;

                const rawIndex = Math.round(startIndex + dy / stepHeight);
                targetIndex = Math.max(0, Math.min(all.length - 1, rawIndex));

                all.forEach((other, i) => {
                    if (other === item) return;
                    let shift = 0;
                    if (startIndex < targetIndex && i > startIndex && i <= targetIndex) shift = -stepHeight;
                    else if (startIndex > targetIndex && i >= targetIndex && i < startIndex) shift = stepHeight;
                    other.style.transform = shift ? `translate3d(0, ${shift.toFixed(1)}px, 0)` : '';
                });
            }

            function onEnd() {
                handle.removeEventListener('pointermove', onMove);
                handle.removeEventListener('pointerup', onEnd);
                handle.removeEventListener('pointercancel', onEnd);
                clearOffsets();
                if (targetIndex !== startIndex) {
                    commitOrder(item, targetIndex);
                    announce(`Moved item to position ${targetIndex + 1} of ${all.length}`);
                }
            }

            handle.addEventListener('pointermove', onMove);
            handle.addEventListener('pointerup', onEnd);
            handle.addEventListener('pointercancel', onEnd);
        });

        // Keyboard reordering: Space grabs/drops, Arrows move, Escape cancels.
        let kbItem = null;
        let kbOrigIds = null;

        listEl.addEventListener('keydown', (e) => {
            const handle = e.target.closest('.m-drag-handle');
            if (!handle) return;
            const item = handle.closest('.m-drag-item');
            if (!item) return;

            if (e.key === ' ' || (e.key === 'Enter' && kbItem === item)) {
                e.preventDefault();
                if (!kbItem) {
                    kbItem = item;
                    kbOrigIds = items().map((el) => el.dataset.id);
                    item.classList.add('is-kb-grabbed');
                    announce(`Grabbed item at position ${items().indexOf(item) + 1}. Use Up and Down arrows to move, Space to drop.`);
                } else {
                    kbItem.classList.remove('is-kb-grabbed');
                    const pos = items().indexOf(kbItem) + 1;
                    announce(`Dropped item at position ${pos}`);
                    kbItem = null;
                    kbOrigIds = null;
                }
                return;
            }

            if (kbItem === item && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
                e.preventDefault();
                const all = items();
                const cur = all.indexOf(item);
                const next = e.key === 'ArrowUp' ? cur - 1 : cur + 1;
                if (next >= 0 && next < all.length) {
                    commitOrder(item, next);
                    handle.focus();
                    announce(`Moved to position ${next + 1} of ${all.length}`);
                }
            } else if (kbItem === item && e.key === 'Escape') {
                e.preventDefault();
                if (kbOrigIds) {
                    kbOrigIds.forEach((id) => {
                        const node = listEl.querySelector(`:scope > .m-drag-item[data-id="${CSS.escape(id)}"]`);
                        if (node) listEl.appendChild(node);
                    });
                    if (typeof onReorder === 'function') onReorder(kbOrigIds, -1, -1);
                }
                kbItem.classList.remove('is-kb-grabbed');
                kbItem = null;
                kbOrigIds = null;
                announce('Reorder cancelled');
            }
        });
    }

    /* ------------------------------------------------------------------------
       #15 AVATAR FAN-OUT
       ------------------------------------------------------------------------ */
    function renderAvatarFanOut(people, { small = false, label = 'Team' } = {}) {
        const itemsHtml = people.map((p) => {
            const bg = p.bg || 'linear-gradient(135deg, #4f46e5, #7c3aed)';
            const initials = p.initials || p.name.split(' ').map((w) => w[0]).slice(0, 2).join('').toUpperCase();
            const tip = p.role ? `${p.name} · ${p.role}` : p.name;
            return `<button type="button" class="m-avatar-item" style="background:${bg};color:#fff;" aria-label="${escapeHtml(tip)}">
                <span>${escapeHtml(initials)}</span>
                <span class="m-avatar-tooltip" role="tooltip">${escapeHtml(tip)}</span>
            </button>`;
        }).join('');
        return `<div class="m-avatar-stack ${small ? 'm-avatar-stack--sm' : ''}" role="group" aria-label="${escapeHtml(label)}">${itemsHtml}</div>`;
    }

    /* ------------------------------------------------------------------------
       #16 TOAST STACK
       Compact layered rear stack; expands on hover/click/focus, collapses cleanly.
       ------------------------------------------------------------------------ */
    function createToastStack() {
        let host = document.getElementById('nyumbaToastStack');
        if (!host) {
            host = document.createElement('div');
            host.id = 'nyumbaToastStack';
            host.className = 'm-toast-stack';
            host.setAttribute('aria-live', 'polite');
            host.setAttribute('aria-label', 'Notifications');
            host.innerHTML = `<div class="m-toast-stack-inner"><span class="m-toast-count-pill"></span></div>`;
            document.body.appendChild(host);
        }

        const inner = host.querySelector('.m-toast-stack-inner');
        const countPill = host.querySelector('.m-toast-count-pill');
        let toasts = [];
        let expanded = false;
        let seq = 0;

        function layout() {
            host.classList.toggle('has-multiple', toasts.length > 1);
            host.classList.toggle('is-expanded', expanded && toasts.length > 1);
            if (countPill) countPill.textContent = `${toasts.length} alerts`;

            let accumHeight = 0;
            // Newest at index 0 (front/bottom)
            toasts.forEach((t, idx) => {
                const el = t.el;
                const h = el.offsetHeight || 66;
                if (expanded || toasts.length === 1) {
                    el.style.setProperty('--toast-y', `${-accumHeight}px`);
                    el.style.setProperty('--toast-scale', '1');
                    el.style.setProperty('--toast-opacity', '1');
                    el.style.zIndex = String(100 - idx);
                    accumHeight += h + 10;
                } else {
                    const visibleDepth = Math.min(idx, 3);
                    const y = visibleDepth * -12;
                    const scale = 1 - visibleDepth * 0.055;
                    const opacity = idx > 3 ? 0 : 1 - visibleDepth * 0.16;
                    el.style.setProperty('--toast-y', `${y}px`);
                    el.style.setProperty('--toast-scale', scale.toFixed(3));
                    el.style.setProperty('--toast-opacity', opacity.toFixed(2));
                    el.style.zIndex = String(100 - idx);
                    if (idx === 0) accumHeight = h;
                }
            });

            inner.style.height = `${Math.max(66, accumHeight)}px`;
        }

        function remove(id) {
            const idx = toasts.findIndex((t) => t.id === id);
            if (idx < 0) return;
            const entry = toasts[idx];
            clearTimeout(entry.timer);
            entry.el.classList.add('is-leaving');
            toasts.splice(idx, 1);
            layout();
            setTimeout(() => {
                entry.el.remove();
                if (toasts.length <= 1) expanded = false;
                layout();
            }, 240);
        }

        function push({ title, desc = '', type = 'info', duration = 4500, onUndo, undoLabel = 'Undo' }) {
            const id = ++seq;
            const iconMap = {
                success: 'fas fa-check',
                warning: 'fas fa-triangle-exclamation',
                danger: 'fas fa-circle-xmark',
                info: 'fas fa-circle-info'
            };
            const el = document.createElement('div');
            el.className = `m-toast m-toast--${type} is-entering`;
            el.setAttribute('role', type === 'danger' ? 'alert' : 'status');
            el.innerHTML = `
                <div class="m-toast-icon"><i class="${iconMap[type] || iconMap.info}"></i></div>
                <div class="m-toast-body">
                    <div class="m-toast-title">${escapeHtml(title)}</div>
                    ${desc ? `<div class="m-toast-desc">${escapeHtml(desc)}</div>` : ''}
                </div>
                <div class="m-toast-actions">
                    ${typeof onUndo === 'function' ? `<button type="button" class="m-toast-undo">${escapeHtml(undoLabel)}</button>` : ''}
                    <button type="button" class="m-toast-close" aria-label="Dismiss notification"><i class="fas fa-times"></i></button>
                </div>`;

            inner.appendChild(el);

            el.querySelector('.m-toast-close').addEventListener('click', (e) => {
                e.stopPropagation();
                remove(id);
            });

            const undoBtn = el.querySelector('.m-toast-undo');
            if (undoBtn && typeof onUndo === 'function') {
                undoBtn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    onUndo();
                    remove(id);
                });
            }

            el.addEventListener('click', () => {
                if (toasts.length > 1) {
                    expanded = !expanded;
                    layout();
                }
            });

            const entry = {
                id,
                el,
                timer: duration > 0 ? setTimeout(() => {
                    if (!expanded) remove(id);
                    else entry.pendingClose = true;
                }, duration) : 0,
                pendingClose: false
            };

            toasts.unshift(entry);
            // Keep max 6 notifications stacked
            if (toasts.length > 6) {
                const oldest = toasts.pop();
                clearTimeout(oldest.timer);
                oldest.el.remove();
            }

            requestAnimationFrame(() => {
                el.classList.remove('is-entering');
                layout();
            });

            return id;
        }

        host.addEventListener('mouseenter', () => {
            if (toasts.length > 1) {
                expanded = true;
                layout();
            }
        });

        host.addEventListener('mouseleave', () => {
            expanded = false;
            layout();
            toasts.slice().forEach((t) => {
                if (t.pendingClose) remove(t.id);
            });
        });

        host.addEventListener('focusin', () => {
            if (toasts.length > 1) {
                expanded = true;
                layout();
            }
        });

        host.addEventListener('focusout', (e) => {
            if (!host.contains(e.relatedTarget)) {
                expanded = false;
                layout();
            }
        });

        return { push, remove, clear: () => toasts.slice().forEach((t) => remove(t.id)) };
    }

    /* ------------------------------------------------------------------------
       #17 SWIPE ACTIONS
       Touch/pointer horizontal swipe reveals stretching action buttons behind row;
       includes accessible toggle button and ArrowLeft/ArrowRight/Escape keys.
       ------------------------------------------------------------------------ */
    function initSwipeRow(rowEl) {
        if (!rowEl || rowEl.dataset.mSwipeBound) return null;
        rowEl.dataset.mSwipeBound = '1';

        const front = rowEl.querySelector('.m-swipe-front');
        const actions = rowEl.querySelector('.m-swipe-actions');
        const actionBtns = Array.from(rowEl.querySelectorAll('.m-swipe-action-btn'));
        const toggleBtn = rowEl.querySelector('.m-swipe-toggle-btn');
        if (!front || !actions) return null;

        let open = false;
        let currentX = 0;

        function maxReveal() {
            return actions.offsetWidth || (actionBtns.length * 74);
        }

        function setX(x) {
            currentX = x;
            const rev = Math.max(1, maxReveal());
            front.style.setProperty('--swipe-x', `${x.toFixed(1)}px`);
            const progress = Math.max(0, Math.min(1.25, Math.abs(x) / rev));
            const stretch = x < 0 ? 0.85 + 0.15 * progress + Math.max(0, progress - 1) * 0.45 : 0.85;
            actionBtns.forEach((b) => {
                b.style.setProperty('--action-stretch', stretch.toFixed(3));
            });
        }

        function setOpen(next) {
            open = next;
            rowEl.classList.toggle('is-open', open);
            setX(open ? -maxReveal() : 0);
            if (toggleBtn) toggleBtn.setAttribute('aria-expanded', String(open));
        }

        toggleBtn?.addEventListener('click', (e) => {
            e.stopPropagation();
            setOpen(!open);
        });

        rowEl.addEventListener('keydown', (e) => {
            if (e.target.closest('input, textarea, select')) return;
            if (e.key === 'ArrowLeft' && e.target.closest('.m-swipe-toggle-btn, .m-swipe-front')) {
                setOpen(true);
            } else if ((e.key === 'ArrowRight' || e.key === 'Escape') && open) {
                setOpen(false);
            }
        });

        let startX = 0;
        let startY = 0;
        let startOffset = 0;
        let dragging = false;
        let axisLocked = null;

        front.addEventListener('pointerdown', (e) => {
            if (e.target.closest('button, a, input')) return;
            startX = e.clientX;
            startY = e.clientY;
            startOffset = open ? -maxReveal() : 0;
            dragging = true;
            axisLocked = null;
        });

        front.addEventListener('pointermove', (e) => {
            if (!dragging) return;
            const dx = e.clientX - startX;
            const dy = e.clientY - startY;
            if (!axisLocked) {
                if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
                axisLocked = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
                if (axisLocked === 'x') {
                    rowEl.classList.add('is-swiping');
                    try { front.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ }
                } else {
                    dragging = false;
                    return;
                }
            }
            const rev = maxReveal();
            const raw = startOffset + dx;
            const clamped = raw > 0 ? raw * 0.18 : raw < -rev ? -rev + (raw + rev) * 0.25 : raw;
            setX(clamped);
        });

        function finishDrag() {
            if (!dragging) return;
            dragging = false;
            rowEl.classList.remove('is-swiping');
            const rev = maxReveal();
            setOpen(currentX < -rev * 0.36);
        }

        front.addEventListener('pointerup', finishDrag);
        front.addEventListener('pointercancel', finishDrag);

        return { open: () => setOpen(true), close: () => setOpen(false), setOpen };
    }

    /* ------------------------------------------------------------------------
       #19 CAROUSEL DEPTH
       Centered sharp card with blurred, scaled-down flanking cards.
       Drag/swipe, arrow buttons, dots, and Left/Right arrow keys.
       ------------------------------------------------------------------------ */
    function initCarouselDepth(carouselEl, { slideWidth = 340 } = {}) {
        if (!carouselEl || carouselEl.dataset.mCarouselBound) return null;
        carouselEl.dataset.mCarouselBound = '1';

        const viewport = carouselEl.querySelector('.m-carousel-viewport');
        const track = carouselEl.querySelector('.m-carousel-track');
        const slides = Array.from(carouselEl.querySelectorAll('.m-carousel-slide'));
        const prevBtn = carouselEl.querySelector('[data-carousel-prev]');
        const nextBtn = carouselEl.querySelector('[data-carousel-next]');
        const dotsHost = carouselEl.querySelector('.m-carousel-dots');
        if (!viewport || !track || !slides.length) return null;

        let active = Math.min(slides.length - 1, Math.floor(slides.length > 2 ? 1 : 0));
        let dragDelta = 0;

        // Build dot controls
        let dots = [];
        if (dotsHost) {
            dotsHost.innerHTML = slides.map((_, i) =>
                `<button type="button" class="m-carousel-dot" aria-label="Go to slide ${i + 1}"></button>`
            ).join('');
            dots = Array.from(dotsHost.querySelectorAll('.m-carousel-dot'));
            dots.forEach((d, i) => d.addEventListener('click', () => goTo(i)));
        }

        function getSlideWidth() {
            const vw = viewport.offsetWidth || 640;
            return Math.min(slideWidth, Math.max(260, vw * 0.82));
        }

        function paint(extraDx = 0) {
            const sw = getSlideWidth();
            carouselEl.style.setProperty('--slide-width', `${sw}px`);
            const vw = viewport.offsetWidth || sw;
            const centerOffset = (vw - sw) / 2;
            const x = centerOffset - active * sw + extraDx;
            track.style.transform = `translate3d(${x.toFixed(2)}px, 0, 0)`;

            slides.forEach((s, i) => {
                const dist = Math.abs(i - active);
                s.classList.toggle('is-active', dist === 0);
                s.classList.toggle('is-near', dist === 1);
                s.classList.toggle('is-far', dist >= 2);
                s.setAttribute('aria-hidden', dist === 0 ? 'false' : 'true');
            });

            dots.forEach((d, i) => d.classList.toggle('is-active', i === active));
        }

        function goTo(index) {
            active = Math.max(0, Math.min(slides.length - 1, index));
            paint(0);
        }

        prevBtn?.addEventListener('click', () => goTo(active - 1 < 0 ? slides.length - 1 : active - 1));
        nextBtn?.addEventListener('click', () => goTo((active + 1) % slides.length));

        slides.forEach((s, i) => {
            s.addEventListener('click', (e) => {
                if (i !== active && !e.target.closest('button, a')) {
                    goTo(i);
                }
            });
        });

        carouselEl.setAttribute('tabindex', '0');
        carouselEl.addEventListener('keydown', (e) => {
            if (e.key === 'ArrowLeft') { e.preventDefault(); goTo(Math.max(0, active - 1)); }
            if (e.key === 'ArrowRight') { e.preventDefault(); goTo(Math.min(slides.length - 1, active + 1)); }
        });

        let dragging = false;
        let startX = 0;

        viewport.addEventListener('pointerdown', (e) => {
            if (e.target.closest('button, a')) return;
            dragging = true;
            startX = e.clientX;
            dragDelta = 0;
            carouselEl.classList.add('is-dragging');
            try { viewport.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ }
        });

        viewport.addEventListener('pointermove', (e) => {
            if (!dragging) return;
            dragDelta = e.clientX - startX;
            paint(dragDelta);
        });

        function endDrag() {
            if (!dragging) return;
            dragging = false;
            carouselEl.classList.remove('is-dragging');
            const sw = getSlideWidth();
            if (dragDelta < -sw * 0.18 && active < slides.length - 1) active++;
            else if (dragDelta > sw * 0.18 && active > 0) active--;
            dragDelta = 0;
            paint(0);
        }

        viewport.addEventListener('pointerup', endDrag);
        viewport.addEventListener('pointercancel', endDrag);

        paint(0);
        if (global.ResizeObserver) {
            new ResizeObserver(() => paint(0)).observe(viewport);
        } else {
            global.addEventListener('resize', () => paint(0));
        }

        return { goTo, refresh: () => paint(0), getActive: () => active };
    }

    /* ------------------------------------------------------------------------
       #20 DELETE COLLAPSE
       Red highlight + subtle strike cue, then folds height smoothly with focus
       restoration to neighboring row or fallback element.
       ------------------------------------------------------------------------ */
    function collapseAndRemove(targetEl, { cueMs = 170, collapseMs = 340, focusFallback, onDone } = {}) {
        if (!targetEl || !targetEl.parentNode) return;

        // Pick sensible focus restoration target before removal.
        let nextFocus = null;
        if (document.activeElement && targetEl.contains(document.activeElement)) {
            const sibNext = targetEl.nextElementSibling;
            const sibPrev = targetEl.previousElementSibling;
            const candidate = (sibNext || sibPrev);
            nextFocus = candidate?.querySelector('button, a, [tabindex="0"]') || candidate || focusFallback || null;
        }

        let wrap = targetEl.closest('.m-collapse-wrap');
        if (!wrap) {
            wrap = document.createElement('div');
            wrap.className = 'm-collapse-wrap';
            const inner = document.createElement('div');
            inner.className = 'm-collapse-inner';
            targetEl.parentNode.insertBefore(wrap, targetEl);
            inner.appendChild(targetEl);
            wrap.appendChild(inner);
        }

        if (prefersReducedMotion()) {
            wrap.remove();
            if (nextFocus && typeof nextFocus.focus === 'function') nextFocus.focus();
            if (typeof onDone === 'function') onDone();
            return;
        }

        wrap.classList.add('is-delete-cue');
        setTimeout(() => {
            wrap.classList.add('is-collapsing');
            setTimeout(() => {
                wrap.remove();
                if (nextFocus && nextFocus.isConnected && typeof nextFocus.focus === 'function') {
                    nextFocus.focus();
                } else if (focusFallback && focusFallback.isConnected) {
                    focusFallback.focus();
                }
                if (typeof onDone === 'function') onDone();
            }, collapseMs);
        }, cueMs);
    }

    /* ------------------------------------------------------------------------
       SIGNATURE VISUAL EFFECTS (Site B)
       Exploded View, Before/After Divider, 3D Flip, Clip-Path Hero Reveal,
       Split-Flap Yard Board, Spotlight X-Ray, Magnetic Type, Dither Scroll.
       ------------------------------------------------------------------------ */
    function initSignatureVisuals(root = document) {
        // #4 Clip-Path Hero Reveal
        const heroReveal = root.querySelector('#heroShowcaseReveal');
        if (heroReveal) {
            requestAnimationFrame(() => heroReveal.classList.add('is-revealed'));
        }

        // #5 Split-Flap Yard Board
        const flapWord = root.querySelector('#splitFlapWord');
        if (flapWord && !flapWord.dataset.sigBound) {
            flapWord.dataset.sigBound = '1';
            const words = ['BRAKES', 'FILTERS', 'SUSPENSION', 'LIGHTING'];
            let idx = 0;
            setInterval(() => {
                idx = (idx + 1) % words.length;
                if (prefersReducedMotion()) {
                    flapWord.textContent = words[idx];
                    return;
                }
                flapWord.classList.remove('is-flipping');
                void flapWord.offsetWidth;
                flapWord.classList.add('is-flipping');
                setTimeout(() => { flapWord.textContent = words[idx]; }, 115);
            }, 3200);
        }

        // #8 Magnetic Type (Hero Accent Only — Subtle, fine-pointer only)
        if (hasFinePointer()) {
            const magWords = root.querySelectorAll('[data-mag-type]');
            magWords.forEach((el) => {
                if (el.dataset.sigMagBound) return;
                el.dataset.sigMagBound = '1';
                const sx = createSpring(0, 340, 26, (v) => {
                    el.style.transform = `translate3d(${v.toFixed(2)}px, ${el._magY || 0}px, 0)`;
                    el._magX = v;
                });
                const sy = createSpring(0, 340, 26, (v) => {
                    el.style.transform = `translate3d(${el._magX || 0}px, ${v.toFixed(2)}px, 0)`;
                    el._magY = v;
                });
                el.addEventListener('pointermove', (e) => {
                    if (prefersReducedMotion() || e.pointerType !== 'mouse') return;
                    const r = el.getBoundingClientRect();
                    const dx = (r.left + r.width / 2) - e.clientX;
                    const dy = (r.top + r.height / 2) - e.clientY;
                    sx.set(Math.max(-6, Math.min(6, dx * 0.14)));
                    sy.set(Math.max(-4, Math.min(4, dy * 0.14)));
                });
                el.addEventListener('pointerleave', () => {
                    sx.set(0);
                    sy.set(0);
                });
            });
        }

        // #2 Before / After Hero Divider (draggable + keyboard)
        const compare = root.querySelector('#heroCompare');
        if (compare && !compare.dataset.sigCompareBound) {
            compare.dataset.sigCompareBound = '1';
            let pct = 54;
            const setSplit = (next) => {
                pct = Math.max(8, Math.min(92, next));
                compare.style.setProperty('--split-pos', `${pct.toFixed(1)}%`);
                compare.setAttribute('aria-valuenow', String(Math.round(pct)));
            };
            let dragging = false;
            const updateFromPointer = (clientX) => {
                const r = compare.getBoundingClientRect();
                setSplit(((clientX - r.left) / Math.max(1, r.width)) * 100);
            };
            compare.addEventListener('pointerdown', (e) => {
                dragging = true;
                try { compare.setPointerCapture(e.pointerId); } catch (_) {}
                updateFromPointer(e.clientX);
            });
            compare.addEventListener('pointermove', (e) => {
                if (dragging) updateFromPointer(e.clientX);
            });
            const endDrag = () => { dragging = false; };
            compare.addEventListener('pointerup', endDrag);
            compare.addEventListener('pointercancel', endDrag);
            compare.addEventListener('keydown', (e) => {
                if (e.key === 'ArrowLeft') { e.preventDefault(); setSplit(pct - 5); }
                else if (e.key === 'ArrowRight') { e.preventDefault(); setSplit(pct + 5); }
                else if (e.key === 'Home') { e.preventDefault(); setSplit(10); }
                else if (e.key === 'End') { e.preventDefault(); setSplit(90); }
            });
        }

        // #3 3D Product Flip
        const flipWrap = root.querySelector('#sigFlipCard');
        if (flipWrap && !flipWrap.dataset.sigFlipBound) {
            flipWrap.dataset.sigFlipBound = '1';
            flipWrap.querySelectorAll('[data-flip-toggle]').forEach((btn) => {
                btn.addEventListener('click', () => {
                    const next = !flipWrap.classList.contains('is-flipped');
                    flipWrap.classList.toggle('is-flipped', next);
                    flipWrap.querySelectorAll('[data-flip-toggle]').forEach((b) => b.setAttribute('aria-pressed', String(next)));
                });
            });
        }

        // #6 Spotlight Inspection X-Ray
        const xrayCard = root.querySelector('#sigXrayCard');
        if (xrayCard && !xrayCard.dataset.sigXrayBound) {
            xrayCard.dataset.sigXrayBound = '1';
            const lockBtn = xrayCard.querySelector('#xrayToggleBtn');
            if (hasFinePointer()) {
                xrayCard.addEventListener('pointermove', (e) => {
                    if (prefersReducedMotion() || xrayCard.classList.contains('is-xray-locked')) return;
                    const r = xrayCard.getBoundingClientRect();
                    xrayCard.style.setProperty('--xray-x', `${(e.clientX - r.left).toFixed(1)}px`);
                    xrayCard.style.setProperty('--xray-y', `${(e.clientY - r.top).toFixed(1)}px`);
                    xrayCard.style.setProperty('--xray-r', '118px');
                });
                xrayCard.addEventListener('pointerleave', () => {
                    if (!xrayCard.classList.contains('is-xray-locked')) {
                        xrayCard.style.setProperty('--xray-r', '0px');
                    }
                });
            }
            lockBtn?.addEventListener('click', () => {
                const locked = !xrayCard.classList.contains('is-xray-locked');
                xrayCard.classList.toggle('is-xray-locked', locked);
                lockBtn.setAttribute('aria-pressed', String(locked));
                if (!locked) xrayCard.style.setProperty('--xray-r', '0px');
            });
        }

        // #1 Exploded View Parts Assembly + #9 Dither Accent Band (Scroll-driven)
        const stage = root.querySelector('#explodedStage');
        const toggleBtn = root.querySelector('#explodedToggleBtn');
        const dither = root.querySelector('#ditherBand');
        let manualExplode = null;

        if (toggleBtn && stage) {
            toggleBtn.addEventListener('click', () => {
                manualExplode = manualExplode === 1 ? 0 : 1;
                stage.style.setProperty('--explode', String(manualExplode));
                toggleBtn.setAttribute('aria-pressed', String(manualExplode === 1));
                toggleBtn.querySelector('span').textContent = manualExplode === 1 ? 'Assemble Kit' : 'Expand Layers';
            });
        }

        if ((stage || dither) && !global._sigScrollBound) {
            global._sigScrollBound = true;
            let raf = 0;
            const updateScroll = () => {
                raf = 0;
                if (prefersReducedMotion()) return;
                if (stage && manualExplode === null) {
                    const r = stage.getBoundingClientRect();
                    const vh = global.innerHeight || 800;
                    // 0 when entering bottom, peaks at 1 around center, reverses smoothly
                    const progress = 1 - Math.min(1, Math.abs((r.top + r.height / 2) - vh * 0.5) / (vh * 0.55));
                    stage.style.setProperty('--explode', Math.max(0, Math.min(1, progress)).toFixed(3));
                }
                if (dither) {
                    dither.style.setProperty('--dither-shift', `${(global.scrollY * 0.18).toFixed(1)}px`);
                }
            };
            global.addEventListener('scroll', () => {
                if (!raf) raf = requestAnimationFrame(updateScroll);
            }, { passive: true });
            updateScroll();
        }
    }

    /* ------------------------------------------------------------------------
       Public API
       ------------------------------------------------------------------------ */
    global.NyumbaMotion = {
        prefersReducedMotion,
        hasFinePointer,
        createSpring,
        initToggleSquash,
        attachHoldToConfirm,
        initMagneticButtons,
        initPillTabs,
        applySkeletonHandoff,
        initProgressButton,
        openOriginMenu,
        closeOriginMenu,
        upgradeSelectToOriginMenu,
        initSearchExpand,
        initVelocitySlider,
        renderLiquidHeart,
        setHeartState,
        initThemeToggle,
        renderOdometer,
        textDecode,
        initDragList,
        renderAvatarFanOut,
        createToastStack,
        initSwipeRow,
        createCheckmarkSvg,
        playCheckmark,
        initCarouselDepth,
        collapseAndRemove,
        initSignatureVisuals
    };
})(window);
