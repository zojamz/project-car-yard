/* =========================================================================
   Project Car Yard — CarSceneStage
   Procedural multi-terrain day/night Canvas engine with class playlists,
   condition tabs, Day/Night toggle, Play/Pause, cyan progress hairline.
   Renders only when visible and only up to a budget of live scenes.
   ========================================================================= */
(function () {
    'use strict';

    /* -------------------- Global budget manager ------------------------- */
    var BudgetManager = (function () {
        var MAX_LIVE = 8;
        var stages = [];
        var io = null;
        var visibility = 'visible';

        function register(stage) { stages.push(stage); }

        function evaluate() {
            /* Priority stages (hero, detail drawers, angle tour) always win
               slots; remaining slots go to the most recently registered
               visible stages so newly opened content paints first. */
            var want = stages.filter(function (s) { return s.visible && visibility === 'visible' && s.playing; });
            want.sort(function (a, b) {
                var pa = a._priority ? 1 : 0, pb = b._priority ? 1 : 0;
                if (pa !== pb) return pb - pa;
                return stages.indexOf(b) - stages.indexOf(a);
            });
            var liveSet = want.slice(0, MAX_LIVE);
            stages.forEach(function (s) {
                if (liveSet.indexOf(s) !== -1) s.activate(); else s.deactivate();
            });
        }
        function prioritize(stage) {
            if (!stage) return;
            stage._priority = true;
            if (!stage.visible) stage.visible = true;
            evaluate();
        }

        function initObserver() {
            if (io || typeof IntersectionObserver === 'undefined') return;
            io = new IntersectionObserver(function (entries) {
                entries.forEach(function (entry) {
                    var found = null;
                    for (var i = 0; i < stages.length; i++) if (stages[i].el === entry.target) found = stages[i];
                    if (found) found.visible = entry.isIntersecting;
                });
                evaluate();
            }, { rootMargin: '120px', threshold: 0.05 });
        }

        function attach() {
            initObserver();
            if (typeof document !== 'undefined') {
                document.addEventListener('visibilitychange', function () {
                    visibility = document.hidden ? 'hidden' : 'visible';
                    evaluate();
                });
                window.addEventListener('resize', evaluate);
            }
        }

        return {
            register: function (stage) {
                register(stage);
                if (typeof document !== 'undefined' && stage.el && io) io.observe(stage.el);
                evaluate();
            },
            evaluate: evaluate,
            prioritize: prioritize,
            attach: attach,
            MAX_LIVE: MAX_LIVE
        };
    })();

    if (typeof document !== 'undefined') BudgetManager.attach();

    /* -------------------- Class playlists -------------------------------- */
    var PLAYLISTS = {
        suv_offroad: ['offroad', 'countryside', 'desert_dunes', 'mountain_pass', 'suburban', 'city'],
        pickup: ['offroad', 'countryside', 'desert_dunes', 'mountain_pass', 'suburban', 'city'],
        lorry_truck: ['highway', 'industrial_yard', 'countryside', 'city', 'wet_rain'],
        bus_coach: ['city', 'suburban', 'highway', 'countryside'],
        supercar: ['city', 'mountain_pass', 'coastal', 'track', 'highway', 'wet_rain'],
        muscle: ['city', 'mountain_pass', 'coastal', 'track', 'highway', 'wet_rain'],
        sports: ['city', 'mountain_pass', 'coastal', 'track', 'highway', 'wet_rain'],
        ev: ['city', 'suburban', 'countryside', 'highway', 'coastal', 'wet_rain'],
        sedan: ['city', 'suburban', 'countryside', 'highway', 'coastal', 'wet_rain'],
        hatch: ['city', 'suburban', 'countryside', 'highway', 'coastal', 'wet_rain'],
        luxury: ['city', 'suburban', 'countryside', 'highway', 'coastal', 'wet_rain'],
        vintage: ['countryside', 'coastal', 'suburban', 'city', 'mountain_pass']
    };

    function playlistFor(cls) { return PLAYLISTS[cls] || PLAYLISTS.sedan; }

    /* -------------------- Palettes --------------------------------------- */
    var SKY = {
        day: { city: '#BFD3E0', suburban: '#C7DAE2', countryside: '#B9D6C9', highway: '#AFC6D6',
               coastal: '#A9D2DE', track: '#C9CBD0', offroad: '#C2D2C6', desert_dunes: '#E6D6A8',
               mountain_pass: '#C4D2DA', industrial_yard: '#B7BFC4', wet_rain: '#9FB0BC' },
        night: { city: '#10212E', suburban: '#0E1C27', countryside: '#0C1A1C', highway: '#0B1A24',
               coastal: '#09202A', track: '#141821', offroad: '#0C1714', desert_dunes: '#241F12',
               mountain_pass: '#0C1A22', industrial_yard: '#12161A', wet_rain: '#0B161E' }
    };
    var GROUND = {
        day: '#9AA6A0', night: '#161B20'
    };
    var ROAD = {
        day: '#5A6168', night: '#1A1F25'
    };

    function lerp(a, b, t) { return a + (b - a) * t; }
    function hexToRgb(h) { h = h.replace('#', ''); return [parseInt(h.slice(0,2),16), parseInt(h.slice(2,4),16), parseInt(h.slice(4,6),16)]; }
    function rgba(hex, a) { var c = hexToRgb(hex); return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')'; }
    function mixHex(h1, h2, t) {
        var a = hexToRgb(h1), b = hexToRgb(h2);
        return 'rgb(' + Math.round(lerp(a[0],b[0],t)) + ',' + Math.round(lerp(a[1],b[1],t)) + ',' + Math.round(lerp(a[2],b[2],t)) + ')';
    }

    /* -------------------- Stage ------------------------------------------ */
    function CarSceneStage(canvas, options) {
        options = options || {};
        this.el = canvas;
        this.ctx = canvas.getContext('2d');
        this.vehicle = options.vehicle || null;
        this.mediaGet = options.mediaGet || function () { return null; };
        this.conditions = options.conditions || (this.vehicle ? playlistFor(this.vehicle.vehicleClass) : ['city']);
        this.stepIndex = 0;
        this.timeOfDay = options.timeOfDay || 'day';
        this.playing = options.autoplay !== false;
        this.visible = false;
        this.active = false;
        this.speed = 1;
        this.photoEl = options.photoEl || null;
        this.creditEl = options.creditEl || null;
        this.progressEl = options.progressEl || null;
        this._t = 0;
        this._last = 0;
        this._fade = 1;        // crossfade factor (1 = fully current frame)
        this._crossfading = false;
        this._stepMs = 4500;
        this._fadeMs = 1000;
        this._raf = null;
        this._dpr = Math.min((typeof window !== 'undefined' && window.devicePixelRatio) || 1, 2);
        this._resize = this.resize.bind(this);
        this.resize();
        var self = this;
        if (typeof window !== 'undefined' && window.ResizeObserver) {
            this._ro = new ResizeObserver(function () { self.resize(); });
            this._ro.observe(canvas);
        }
        BudgetManager.register(this);
        this._tryPhoto();
    }

    CarSceneStage.prototype.resize = function () {
        var rect = this.el.getBoundingClientRect();
        var w = Math.max(160, Math.round(rect.width));
        var h = Math.max(120, Math.round(rect.height));
        this._w = w; this._h = h;
        this.el.width = w * this._dpr;
        this.el.height = h * this._dpr;
        this.ctx.setTransform(this._dpr, 0, 0, this._dpr, 0, 0);
    };

    CarSceneStage.prototype._tryPhoto = function () {
        if (!this.photoEl) return;
        var media = this.mediaGet(this.vehicle);
        var img = this.photoEl.querySelector('[data-home-image]') || this.photoEl.querySelector('img');
        if (media && media.heroImage) {
            img.src = media.heroImage;
            this.photoEl.hidden = false;
            this.el.style.visibility = 'hidden';
            if (this.creditEl && media.credit) {
                this.creditEl.hidden = false;
                var txt = this.creditEl.querySelector('[data-home-credit-text]');
                var link = this.creditEl.querySelector('[data-home-credit-link]');
                if (txt) txt.textContent = (media.credit || '') + (media.license ? ' — ' + media.license : '');
                if (link && media.source) { link.href = media.source; link.textContent = 'Source'; }
            }
        } else {
            this.photoEl.hidden = true;
            this.el.style.visibility = 'visible';
            if (this.creditEl) this.creditEl.hidden = true;
        }
    };

    CarSceneStage.prototype.currentCondition = function () { return this.conditions[this.stepIndex % this.conditions.length]; };

    CarSceneStage.prototype.setCondition = function (cond) {
        this.conditions.forEach(function (c, i) { if (c === cond) this.stepIndex = i; }, this);
        this._restartStep();
    };
    CarSceneStage.prototype.setTimeOfDay = function (tod) { this.timeOfDay = tod; this._restartStep(); };
    CarSceneStage.prototype.toggleTime = function () { this.timeOfDay = this.timeOfDay === 'day' ? 'night' : 'day'; this._restartStep(); };
    CarSceneStage.prototype.play = function () { this.playing = true; BudgetManager.evaluate(); };
    CarSceneStage.prototype.pause = function () { this.playing = false; this._stopLoop(); };
    CarSceneStage.prototype.next = function () { this.stepIndex = (this.stepIndex + 1) % this.conditions.length; this._restartStep(); };

    CarSceneStage.prototype._restartStep = function () { this._stepStart = null; this._fade = 0; };

    CarSceneStage.prototype.activate = function () {
        if (this.active) return;
        this.active = true;
        this._tryPhoto();
        if (this.playing && !this._raf) this._loop();
    };
    CarSceneStage.prototype.deactivate = function () {
        this.active = false;
        this._stopLoop();
    };
    CarSceneStage.prototype._stopLoop = function () {
        if (this._raf) { cancelAnimationFrame(this._raf); this._raf = null; }
    };

    CarSceneStage.prototype._loop = function () {
        var self = this;
        function step(ts) {
            if (!self.active || !self.playing) { self._raf = null; return; }
            if (!self._last) self._last = ts;
            var dt = Math.min(64, ts - self._last); self._last = ts;
            self._t += dt * self.speed;
            self._advance(ts);
            self.render();
            self._raf = requestAnimationFrame(step);
        }
        this._raf = requestAnimationFrame(step);
    };

    CarSceneStage.prototype._advance = function (ts) {
        if (this._stepStart == null) this._stepStart = ts;
        var elapsed = ts - this._stepStart;
        if (elapsed > this._stepMs) {
            if (!this._crossfading) {
                this._crossfading = true;
                this._fadeStart = ts;
                this._prevCondition = this.currentCondition();
                this._prevTod = this.timeOfDay;
                this.stepIndex = (this.stepIndex + 1) % this.conditions.length;
            }
        }
        if (this._crossfading) {
            var f = (ts - this._fadeStart) / this._fadeMs;
            this._fade = Math.min(1, f);
            if (f >= 1) { this._crossfading = false; this._stepStart = ts; this._fade = 1; }
        }
        if (this.progressEl) {
            var p = this._crossfading ? (ts - this._fadeStart) / this._fadeMs : Math.min(1, elapsed / this._stepMs);
            this.progressEl.style.setProperty('--scene-progress', (p * 100).toFixed(1) + '%');
        }
    };

    /* -------------------- Rendering -------------------------------------- */
    CarSceneStage.prototype.render = function () {
        var ctx = this.ctx, w = this._w, h = this._h;
        var cond = this.currentCondition(), tod = this.timeOfDay;
        this._drawScene(ctx, w, h, cond, tod, this._t, 1);
        if (this._crossfading) {
            this._drawScene(ctx, w, h, this._prevCondition, this._prevTod, this._t - this._stepMs * 0.6, this._fade);
        }
    };

    CarSceneStage.prototype._drawScene = function (ctx, w, h, cond, tod, t, alpha) {
        var self = this;
        ctx.save();
        ctx.globalAlpha = alpha;
        var skyTop = SKY[tod][cond] || SKY[tod].city;
        var skyBot = mixHex(skyTop, tod === 'day' ? '#E8EEF0' : '#1C252C', 0.45);
        var horizon = Math.round(h * (cond === 'desert_dunes' ? 0.52 : 0.62));
        var grd = ctx.createLinearGradient(0, 0, 0, horizon);
        grd.addColorStop(0, tod === 'day' ? skyTop : mixHex(skyTop, '#000000', 0.18));
        grd.addColorStop(1, skyBot);
        ctx.fillStyle = grd; ctx.fillRect(0, 0, w, horizon);

        self._drawSkyElements(ctx, w, h, cond, tod, t, horizon);
        self._drawMidground(ctx, w, h, cond, tod, t, horizon);
        self._drawRoad(ctx, w, h, cond, tod, t, horizon);

        var ground = ctx.createLinearGradient(0, horizon, 0, h);
        ground.addColorStop(0, GROUND[tod]);
        ground.addColorStop(1, mixHex(GROUND[tod], '#000000', 0.12));
        ctx.fillStyle = ground; ctx.fillRect(0, horizon, w, h - horizon);

        self._drawVehicle(ctx, w, h, cond, tod, t, horizon);
        self._drawContactShadow(ctx, w, h, horizon);
        ctx.restore();
    };

    CarSceneStage.prototype._drawSkyElements = function (ctx, w, h, cond, tod, t, horizon) {
        var isNight = tod === 'night';
        if (cond === 'wet_rain') {
            ctx.strokeStyle = rgba('#9FB4C0', isNight ? 0.25 : 0.35);
            ctx.lineWidth = 1;
            for (var i = 0; i < 40; i++) {
                var rx = (i * 53 + (t * 0.5) % w) % w;
                var ry = (i * 37 + (t * 0.9) % horizon) % horizon;
                ctx.beginPath(); ctx.moveTo(rx, ry); ctx.lineTo(rx - 4, ry + 12); ctx.stroke();
            }
        }
        if (isNight) {
            ctx.fillStyle = '#0A1118';
            ctx.fillRect(0, 0, w, Math.round(horizon * 0.82));
            ctx.fillStyle = '#F4F7FA';
            for (var s = 0; s < 34; s++) {
                var sx = (s * 71 % w), sy = ((s * 43) % Math.round(horizon * 0.7));
                ctx.beginPath(); ctx.arc(sx, sy, s % 5 === 0 ? 1.6 : 1, 0, 7); ctx.fill();
            }
            // moon
            ctx.fillStyle = '#EAF2F6';
            ctx.beginPath(); ctx.arc(w * 0.82, horizon * 0.22, 14, 0, 7); ctx.fill();
        } else {
            // sun glow (allowed inside canvas only)
            var sg = ctx.createRadialGradient(w * 0.8, horizon * 0.28, 4, w * 0.8, horizon * 0.28, 60);
            sg.addColorStop(0, rgba('#FFE9A8', 0.5));
            sg.addColorStop(1, rgba('#FFE9A8', 0));
            ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(w * 0.8, horizon * 0.28, 60, 0, 7); ctx.fill();
            // clouds
            ctx.fillStyle = rgba('#FFFFFF', 0.7);
            for (var c = 0; c < 3; c++) {
                var cx = ((c * 220 + t * 0.01) % (w + 160)) - 80;
                var cy = horizon * (0.2 + c * 0.12);
                this._cloud(ctx, cx, cy, 26 + c * 6);
            }
        }
    };

    CarSceneStage.prototype._cloud = function (ctx, x, y, r) {
        ctx.beginPath();
        ctx.arc(x, y, r, 0, 7); ctx.arc(x + r, y + 4, r * 0.8, 0, 7);
        ctx.arc(x - r * 0.8, y + 6, r * 0.6, 0, 7); ctx.fill();
    };

    CarSceneStage.prototype._drawMidground = function (ctx, w, h, cond, tod, t, horizon) {
        var isNight = tod === 'night';
        var base = isNight ? '#1A2228' : '#7E8A86';
        var far = mixHex(base, '#000000', 0.1);
        ctx.fillStyle = far;
        var seed = cond.length * 13;
        if (cond === 'city' || cond === 'industrial_yard') {
            var n = Math.ceil(w / 56);
            for (var i = 0; i < n; i++) {
                var bw = 30 + ((i * 29 + seed) % 26);
                var bh = 30 + ((i * 53 + seed) % 70);
                var bx = i * 56;
                ctx.fillStyle = mixHex(base, '#000000', (i % 3) * 0.06);
                ctx.fillRect(bx, horizon - bh, bw, bh);
                if (isNight) { this._windows(ctx, bx, horizon - bh, bw, bh, t); }
            }
        } else if (cond === 'coastal') {
            // cliffs + waves
            ctx.fillStyle = base;
            ctx.beginPath(); ctx.moveTo(0, horizon); ctx.lineTo(0, horizon - 30);
            ctx.quadraticCurveTo(w * 0.2, horizon - 50, w * 0.4, horizon - 34);
            ctx.quadraticCurveTo(w * 0.7, horizon - 60, w, horizon - 28); ctx.lineTo(w, horizon); ctx.fill();
            ctx.strokeStyle = rgba('#FFFFFF', 0.5); ctx.lineWidth = 2;
            for (var wv = 0; wv < 4; wv++) { var wy = horizon + 10 + wv * 6; ctx.beginPath(); ctx.moveTo(0, wy); ctx.lineTo(w, wy); ctx.globalAlpha *= 1; ctx.stroke(); }
        } else if (cond === 'mountain_pass' || cond === 'offroad' || cond === 'desert_dunes') {
            ctx.fillStyle = mixHex(base, cond === 'desert_dunes' ? '#C9B273' : '#000000', 0.06);
            ctx.beginPath(); ctx.moveTo(0, horizon);
            for (var m = 0; m <= 6; m++) { var mx = (m / 6) * w; var my = horizon - (m % 2 ? 46 : 24) - ((m * 17) % 18); ctx.lineTo(mx, my); }
            ctx.lineTo(w, horizon); ctx.fill();
            // pines / boulders
            ctx.fillStyle = isNight ? '#0E171B' : '#5B6B62';
            for (var p = 0; p < 10; p++) { var px = (p * 97 + 30) % w; this._pine(ctx, px, horizon - 4); }
        } else { // countryside / suburban / highway
            ctx.fillStyle = mixHex(base, '#000000', 0.04);
            ctx.fillRect(0, horizon - 16, w, 16);
            ctx.fillStyle = isNight ? '#0E1A14' : '#5E7A5E';
            for (var tr = 0; tr < 7; tr++) { var tx = (tr * 140 + 60) % w; this._tree(ctx, tx, horizon - 16); }
            if (cond === 'highway') { this._highwayLamps(ctx, w, horizon, isNight, t); }
        }
    };

    CarSceneStage.prototype._windows = function (ctx, x, y, bw, bh, t) {
        ctx.fillStyle = '#F4D27A';
        for (var r = 0; r < 4; r++) for (var c = 0; c < 3; c++) {
            if ((r + c + Math.floor(t / 800)) % 4 === 0) continue;
            ctx.fillRect(x + 6 + c * (bw / 3.2), y + 8 + r * (bh / 5), 6, 6);
        }
    };
    CarSceneStage.prototype._pine = function (ctx, x, y) {
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 8, y); ctx.lineTo(x, y - 26); ctx.closePath(); ctx.fill();
        ctx.beginPath(); ctx.moveTo(x, y - 10); ctx.lineTo(x - 10, y - 10); ctx.lineTo(x, y - 34); ctx.closePath(); ctx.fill();
    };
    CarSceneStage.prototype._tree = function (ctx, x, y) {
        ctx.beginPath(); ctx.arc(x, y - 14, 12, 0, 7); ctx.fill();
        ctx.fillStyle = '#6B4A2E'; ctx.fillRect(x - 2, y - 4, 4, 6); ctx.fillStyle = this._treeTop || '#5E7A5E';
    };
    CarSceneStage.prototype._highwayLamps = function (ctx, w, horizon, isNight, t) {
        for (var i = 0; i < 4; i++) {
            var lx = (i * (w / 4) + (t * 0.02) % (w / 4)) % w;
            ctx.strokeStyle = isNight ? '#2A3238' : '#8A9296'; ctx.lineWidth = 2;
            ctx.beginPath(); ctx.moveTo(lx, horizon - 40); ctx.lineTo(lx, horizon); ctx.stroke();
            if (isNight) { ctx.fillStyle = rgba('#FFE9A8', 0.7); ctx.beginPath(); ctx.arc(lx, horizon - 42, 3, 0, 7); ctx.fill(); }
        }
    };

    CarSceneStage.prototype._drawRoad = function (ctx, w, h, cond, tod, t, horizon) {
        var roadY = h - Math.round((h - horizon) * 0.32);
        ctx.strokeStyle = ROAD[tod]; ctx.lineWidth = Math.max(2, h * 0.02);
        ctx.beginPath(); ctx.moveTo(0, roadY); ctx.lineTo(w, roadY); ctx.stroke();
        // lane dashes (scroll with wheel speed)
        if (cond !== 'offroad' && cond !== 'desert_dunes') {
            ctx.fillStyle = tod === 'night' ? rgba('#00C8F0', 0.6) : '#E4E8EC';
            var dash = 18, gap = 22, span = dash + gap;
            var off = (t * 0.08) % span;
            for (var x = -off; x < w; x += span) ctx.fillRect(x, roadY - 1.5, dash, 3);
        } else {
            // gravel / mud ruts
            ctx.strokeStyle = rgba(tod === 'night' ? '#2A3238' : '#6B6A5E', 0.7); ctx.lineWidth = 1.5;
            var off2 = (t * 0.05) % 26;
            for (var r = 0; r < 3; r++) { ctx.beginPath(); ctx.moveTo(-off2, roadY - 6 + r * 6); ctx.lineTo(w, roadY - 6 + r * 6); ctx.stroke(); }
        }
        if (cond === 'wet_rain') {
            var refl = ctx.createLinearGradient(0, roadY, 0, h);
            refl.addColorStop(0, rgba('#9FB4C0', 0.25)); refl.addColorStop(1, rgba('#9FB4C0', 0));
            ctx.fillStyle = refl; ctx.fillRect(0, roadY, w, h - roadY);
        }
    };

    CarSceneStage.prototype._drawContactShadow = function (ctx, w, h, horizon) {
        var cx = w * 0.46, groundY = h - Math.round((h - horizon) * 0.26);
        ctx.fillStyle = 'rgba(10,17,24,0.18)';
        ctx.beginPath(); ctx.ellipse(cx, groundY + 4, w * 0.2, 7, 0, 0, 7); ctx.fill();
    };

    /* ---- Vehicle drawing by silhouette (stylized, factory paint) -------- */
    CarSceneStage.prototype._drawVehicle = function (ctx, w, h, cond, tod, t, horizon) {
        var v = this.vehicle;
        if (!v) return;
        var groundY = h - Math.round((h - horizon) * 0.26);
        var scale = Math.min(w, h * 1.6) / 520;
        var cx = w * 0.46;
        var color = v.factoryColorHex || '#C8102E';
        var isNight = tod === 'night';
        var isEv = v.powertrain === 'EV' || v.powertrain === 'ev';
        var wheelR = 26 * scale;
        var wheelBase = 150 * scale;
        var wheelAngle = t * 0.05;

        var draw = this['_draw_' + (v.silhouette || 'sedan')] || this._draw_sedan;
        draw.call(this, ctx, cx, groundY, scale, color, isNight, wheelR, wheelBase, v);

        // wheels (shared)
        this._wheels(ctx, cx, groundY, wheelBase, wheelR, wheelAngle, isNight, v);

        // exhaust — NEVER on EVs
        if (!isEv && v.vehicleClass !== 'lorry_truck' && v.vehicleClass !== 'bus_coach' && v.silhouette !== 'vintage_classic') {
            if (Math.random() > 0.4) {
                ctx.fillStyle = rgba('#9AA6A0', isNight ? 0.12 : 0.2);
                var ex = cx + wheelBase * 0.55;
                ctx.beginPath(); ctx.arc(ex + (t * 0.03 % 30), groundY - wheelR * 0.4, 3 + (t * 0.005 % 4), 0, 7); ctx.fill();
            }
        }
        // dust for offroad
        if (cond === 'offroad' || cond === 'desert_dunes') {
            ctx.fillStyle = rgba('#C9B273', 0.25);
            for (var d = 0; d < 3; d++) { ctx.beginPath(); ctx.arc(cx - wheelBase * 0.6, groundY - 6 + d * 3, 6 + d * 3 + (t * 0.01 % 6), 0, 7); ctx.fill(); }
        }
        // night lights
        if (isNight) this._nightLights(ctx, cx, groundY, scale, wheelR, wheelBase, v);
    };

    CarSceneStage.prototype._wheels = function (ctx, cx, groundY, base, r, angle, isNight, v) {
        var twin = v.silhouette === 'lorry_cabover' || v.silhouette === 'lorry_heavy';
        var xs = [cx - base * 0.5, cx + base * 0.5];
        if (twin) xs.push(cx + base * 0.72, cx + base * 0.86);
        xs.forEach(function (x, i) {
            // tyre
            ctx.fillStyle = '#15181C'; ctx.beginPath(); ctx.arc(x, groundY - r, r, 0, 7); ctx.fill();
            // rim
            ctx.strokeStyle = isNight ? '#00C8F0' : '#C2CCD6'; ctx.lineWidth = 2;
            ctx.beginPath(); ctx.arc(x, groundY - r, r * 0.55, 0, 7); ctx.stroke();
            // spokes
            ctx.save(); ctx.translate(x, groundY - r); ctx.rotate(angle + i);
            ctx.strokeStyle = isNight ? '#00C8F0' : '#8A9296'; ctx.lineWidth = 1.5;
            for (var s = 0; s < 5; s++) { ctx.rotate(1.2566); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -r * 0.5); ctx.stroke(); }
            ctx.restore();
        });
    };

    CarSceneStage.prototype._nightLights = function (ctx, cx, groundY, scale, r, base, v) {
        // headlight beam forward
        var hx = cx + base * 0.6, hy = groundY - 30 * scale;
        var beam = ctx.createLinearGradient(hx, hy, hx + 120, hy);
        beam.addColorStop(0, rgba('#FFE9A8', 0.32)); beam.addColorStop(1, rgba('#FFE9A8', 0));
        ctx.fillStyle = beam; ctx.beginPath();
        ctx.moveTo(hx, hy); ctx.lineTo(hx + 130, hy - 26); ctx.lineTo(hx + 130, hy + 26); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#FFF3C8'; ctx.beginPath(); ctx.arc(hx, hy, 3.5, 0, 7); ctx.fill();
        // taillight
        ctx.fillStyle = '#C93636'; ctx.beginPath(); ctx.arc(cx - base * 0.62, groundY - 28 * scale, 3, 0, 7); ctx.fill();
        // cab markers for lorries
        if (v.silhouette === 'lorry_cabover' || v.silhouette === 'lorry_heavy') {
            ctx.fillStyle = '#FFE9A8';
            for (var m = 0; m < 3; m++) ctx.fillRect(cx - base * 0.3 + m * 14 * scale, groundY - 64 * scale, 3, 3);
        }
    };

    /* ---- Silhouette bodies (simple, paint-filled, panel lines) --------- */
    function body(ctx, x0, y, w, h, color, isNight) {
        ctx.fillStyle = color; ctx.fillRect(x0, y, w, h);
        ctx.strokeStyle = rgba('#0A1118', isNight ? 0.55 : 0.4); ctx.lineWidth = 1.4;
        ctx.strokeRect(x0, y, w, h);
        ctx.strokeStyle = rgba('#FFFFFF', 0.22); ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(x0, y + 2); ctx.lineTo(x0 + w, y + 2); ctx.stroke();
    }
    function glass(ctx, x0, y, w, h, isNight) { ctx.fillStyle = isNight ? 'rgba(10,30,40,0.85)' : 'rgba(120,150,165,0.55)'; ctx.fillRect(x0, y, w, h); }
    function sheen(ctx, x0, y, w, h, color) {
        ctx.fillStyle = rgba('#FFFFFF', 0.1); ctx.beginPath();
        ctx.moveTo(x0, y); ctx.lineTo(x0 + w * 0.5, y); ctx.lineTo(x0 + w * 0.3, y + h); ctx.lineTo(x0, y + h); ctx.closePath(); ctx.fill();
    }

    CarSceneStage.prototype._draw_sedan = function (ctx, cx, gy, s, color, night, r, base, v) {
        var x0 = cx - base * 0.55, bw = base * 1.1, by = gy - r - 40 * s, bh = 40 * s;
        body(ctx, x0, by, bw, bh, color, night);
        var gc = x0 + bw * 0.18, gw = bw * 0.64, gh = bh * 0.62;
        glass(ctx, gc, by - gh, gw, gh, night);
        sheen(ctx, x0, by, bw, bh, color);
    };
    CarSceneStage.prototype._draw_coupe = function (ctx, cx, gy, s, color, night, r, base, v) {
        var x0 = cx - base * 0.5, bw = base, by = gy - r - 36 * s, bh = 36 * s;
        body(ctx, x0, by, bw, bh, color, night);
        glass(ctx, x0 + bw * 0.22, by - bh * 0.7, bw * 0.56, bh * 0.7, night);
        sheen(ctx, x0, by, bw, bh, color);
    };
    CarSceneStage.prototype._draw_hatch = function (ctx, cx, gy, s, color, night, r, base, v) {
        var x0 = cx - base * 0.5, bw = base, by = gy - r - 34 * s, bh = 34 * s;
        body(ctx, x0, by, bw, bh, color, night);
        glass(ctx, x0 + bw * 0.2, by - bh * 0.55, bw * 0.6, bh * 0.55, night);
        sheen(ctx, x0, by, bw, bh, color);
    };
    CarSceneStage.prototype._draw_muscle = function (ctx, cx, gy, s, color, night, r, base, v) {
        var x0 = cx - base * 0.58, bw = base * 1.16, by = gy - r - 38 * s, bh = 38 * s;
        body(ctx, x0, by, bw, bh, color, night);
        glass(ctx, x0 + bw * 0.2, by - bh * 0.5, bw * 0.5, bh * 0.5, night);
        sheen(ctx, x0, by, bw, bh, color);
        // hood scoop
        ctx.fillStyle = rgba('#000000', 0.25); ctx.fillRect(x0 + bw * 0.7, by - 3, 18 * s, 4 * s);
    };
    CarSceneStage.prototype._draw_supercar = function (ctx, cx, gy, s, color, night, r, base, v) {
        var x0 = cx - base * 0.6, bw = base * 1.2, by = gy - r - 30 * s, bh = 30 * s;
        ctx.fillStyle = color; ctx.beginPath();
        ctx.moveTo(x0, by + bh); ctx.lineTo(x0 + bw * 0.12, by);
        ctx.quadraticCurveTo(x0 + bw * 0.5, by - 14 * s, x0 + bw * 0.88, by);
        ctx.lineTo(x0 + bw, by + bh); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = rgba('#0A1118', night ? 0.55 : 0.4); ctx.lineWidth = 1.4; ctx.stroke();
        glass(ctx, x0 + bw * 0.3, by - 6 * s, bw * 0.4, 8 * s, night);
        sheen(ctx, x0, by, bw, bh, color);
    };
    CarSceneStage.prototype._draw_suv_offroad = function (ctx, cx, gy, s, color, night, r, base, v) {
        var x0 = cx - base * 0.55, bw = base * 1.1, by = gy - r - 54 * s, bh = 54 * s;
        body(ctx, x0, by, bw, bh, color, night);
        glass(ctx, x0 + bw * 0.12, by - bh * 0.5, bw * 0.4, bh * 0.5, night);
        glass(ctx, x0 + bw * 0.56, by - bh * 0.5, bw * 0.34, bh * 0.5, night);
        // roof rack
        ctx.fillStyle = rgba('#15181C', 0.8); ctx.fillRect(x0 + bw * 0.1, by - 5 * s, bw * 0.8, 4 * s);
        sheen(ctx, x0, by, bw, bh, color);
    };
    CarSceneStage.prototype._draw_pickup = function (ctx, cx, gy, s, color, night, r, base, v) {
        var x0 = cx - base * 0.6, bw = base * 1.2, by = gy - r - 46 * s, bh = 46 * s;
        body(ctx, x0, by, bw * 0.62, bh, color, night); // cab
        body(ctx, x0 + bw * 0.66, by + bh * 0.28, bw * 0.34, bh * 0.72, color, night); // bed
        glass(ctx, x0 + bw * 0.1, by - bh * 0.5, bw * 0.42, bh * 0.5, night);
        sheen(ctx, x0, by, bw * 0.62, bh, color);
    };
    CarSceneStage.prototype._draw_van = function (ctx, cx, gy, s, color, night, r, base, v) {
        var x0 = cx - base * 0.55, bw = base * 1.1, by = gy - r - 50 * s, bh = 50 * s;
        body(ctx, x0, by, bw, bh, color, night);
        glass(ctx, x0 + bw * 0.04, by - bh * 0.4, bw * 0.18, bh * 0.4, night);
        glass(ctx, x0 + bw * 0.3, by - bh * 0.4, bw * 0.6, bh * 0.4, night);
    };
    CarSceneStage.prototype._draw_vintage_classic = function (ctx, cx, gy, s, color, night, r, base, v) {
        var x0 = cx - base * 0.55, bw = base * 1.1, by = gy - r - 38 * s, bh = 38 * s;
        body(ctx, x0, by, bw, bh, color, night);
        glass(ctx, x0 + bw * 0.2, by - bh * 0.45, bw * 0.6, bh * 0.45, night);
        sheen(ctx, x0, by, bw, bh, color);
        // chrome bumper
        ctx.fillStyle = '#D6DEE6'; ctx.fillRect(x0 - 3 * s, by + bh - 4 * s, bw + 6 * s, 4 * s);
    };
    CarSceneStage.prototype._draw_bus_coach = function (ctx, cx, gy, s, color, night, r, base, v) {
        var x0 = cx - base * 0.7, bw = base * 1.4, by = gy - r - 60 * s, bh = 60 * s;
        body(ctx, x0, by, bw, bh, color, night);
        glass(ctx, x0 + bw * 0.08, by - bh * 0.62, bw * 0.7, bh * 0.62, night);
        // window rows
        ctx.fillStyle = isNightGlass(night); ctx.fillRect(x0 + bw * 0.8, by - bh * 0.62, bw * 0.16, bh * 0.62);
        sheen(ctx, x0, by, bw, bh, color);
    };
    CarSceneStage.prototype._draw_lorry_cabover = function (ctx, cx, gy, s, color, night, r, base, v) {
        var x0 = cx - base * 0.7, bw = base * 1.4, by = gy - r - 58 * s, bh = 58 * s;
        body(ctx, x0, by, bw * 0.4, bh, color, night); // cab
        body(ctx, x0 + bw * 0.42, by + bh * 0.2, bw * 0.58, bh * 0.8, '#5A6168', night); // box
        glass(ctx, x0 + bw * 0.06, by - bh * 0.45, bw * 0.26, bh * 0.45, night);
        sheen(ctx, x0, by, bw * 0.4, bh, color);
    };
    CarSceneStage.prototype._draw_lorry_heavy = function (ctx, cx, gy, s, color, night, r, base, v) {
        var x0 = cx - base * 0.75, bw = base * 1.5, by = gy - r - 64 * s, bh = 64 * s;
        body(ctx, x0, by, bw * 0.34, bh, '#C8102E', night); // cab
        body(ctx, x0 + bw * 0.36, by + bh * 0.15, bw * 0.64, bh * 0.85, '#5A6168', night); // trailer
        glass(ctx, x0 + bw * 0.04, by - bh * 0.5, bw * 0.24, bh * 0.5, night);
        sheen(ctx, x0, by, bw * 0.34, bh, '#C8102E');
    };

    function isNightGlass(night) { return night ? 'rgba(10,30,40,0.85)' : 'rgba(120,150,165,0.55)'; }

    /* -------------------- Factory --------------------------------------- */
    function create(canvas, options) { return new CarSceneStage(canvas, options); }

    window.CarSceneStage = CarSceneStage;
    window.SceneBudget = BudgetManager;
    window.createCarScene = create;
})();
