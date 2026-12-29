/* =========================================================================
   Project Car Yard — CarAngleTour (7-POV inspection viewer)
   POVs: Engine, Boot space, Passenger side (interior), Interior ·
   Driver & co-driver (wide cockpit), Front (emblem/headlights), Back
   (logo/taillights) and Side. Each POV resolves to a verified
   manifest photo when one exists (entry.povs, then legacy angles, then
   hero), otherwise to the procedural canvas: exterior angles reuse the
   CarSceneStage framing, interiors use the cockpit painter below.
   Usage: window.CarAngleTour.create(containerEl, vehicle, { onClose })
   ========================================================================= */
(function () {
    'use strict';

    var ANGLES = [
        { id: 'front-quarter', label: 'Front ¾' },
        { id: 'side', label: 'Side' },
        { id: 'rear-quarter', label: 'Rear ¾' },
        { id: 'front', label: 'Front' },
        { id: 'rear', label: 'Rear' },
        { id: 'detail', label: 'Detail' }
    ];
    /* the seven POVs, in tour order: engine, boot space, passenger-side
       interior, driver & co-driver interior, front, back, side */
    var POVS = [
        { id: 'engine', label: 'Engine', kind: 'detail', detail: 'engine', angle: 'detail-view' },
        { id: 'boot', label: 'Boot space', kind: 'detail', detail: 'boot', angle: 'detail-view' },
        { id: 'int-passenger', label: 'Passenger side', kind: 'interior', side: 'passenger', angle: 'interior' },
        { id: 'int-cabin', label: 'Interior · Driver & co-driver', kind: 'interior', side: 'cockpit', angle: 'interior' },
        { id: 'ext-front', label: 'Front', kind: 'exterior', angle: 'front' },
        { id: 'ext-rear', label: 'Back', kind: 'exterior', angle: 'rear' },
        { id: 'ext-side', label: 'Side', kind: 'exterior', angle: 'side' }
    ];
    var INITIAL_POV_INDEX = 4; /* Front: tour opens on the front view */
    var POV_BY_ID = {};
    POVS.forEach(function (p) { POV_BY_ID[p.id] = p; });
    var LEGACY_TO_POV = { 'front-quarter': 'ext-front', 'side': 'ext-side', 'rear-quarter': 'ext-rear', 'front': 'ext-front', 'rear': 'ext-rear', 'detail': 'engine', 'interior': 'int-cabin', 'ext-front-quarter': 'ext-front', 'ext-rear-quarter': 'ext-rear', 'int-driver': 'int-cabin', 'int-cockpit': 'int-cabin', 'int-rear': 'int-cabin' };
    var CONDITIONS = ['city', 'suburban', 'countryside', 'offroad', 'highway', 'coastal', 'mountain_pass', 'industrial_yard', 'wet_rain', 'desert_dunes', 'track'];
    var RHD_COUNTRIES = { 'Japan': 1, 'India': 1, 'Australia': 1, 'Kenya': 1, 'South Africa': 1, 'Uganda': 1, 'United Kingdom': 1, 'Thailand': 1, 'Pakistan': 1, 'Bangladesh': 1, 'Sri Lanka': 1, 'New Zealand': 1, 'Ireland': 1, 'Cyprus': 1, 'Malta': 1 };

    function prettyCond(c) {
        return String(c || '').replace(/_/g, ' ').replace(/\b\w/g, function (ch) { return ch.toUpperCase(); });
    }
    function esc(s) {
        return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }
    function mediaFor(vehicle) {
        var m = window.NyumbaMedia && window.NyumbaMedia.getVehicleMedia(vehicle);
        var registry = window.NyumbaUserMedia && window.NyumbaUserMedia.vehicles ? window.NyumbaUserMedia.vehicles : {};
        var user = vehicle && registry[vehicle.slug];
        if (!user) return m || { angles: {}, povs: {}, videos: {}, heroImage: null };
        var base = m || { angles: {}, povs: {}, videos: {}, heroImage: null };
        var videos = Array.isArray(user.videos) ? user.videos : base.videos;
        if (Array.isArray(base.videos) && Array.isArray(user.videos)) videos = base.videos.concat(user.videos);
        return Object.assign({}, base, user, {
            heroImage: user.heroImage || base.heroImage || null,
            angles: Object.assign({}, base.angles || {}, user.angles || {}),
            povs: Object.assign({}, base.povs || {}, user.povs || {}),
            videos: videos
        });
    }
    function isRHD(vehicle) {
        return !!(vehicle && vehicle.country && RHD_COUNTRIES[vehicle.country]);
    }

    /* -------------------- realistic interior painter -------------------- */
    /* Three perspective cabin framings (matching the reference photos):
       driver-side across the cabin, wide cockpit through the windshield,
       and rear-seat looking forward. RHD cabins are drawn by mirroring
       the LHD composition, so the steering wheel side is always correct.
       These procedural renders are the fallback when no verified
       model-matched interior photo exists in the manifest. */
    function rr(ctx, x, y, w, h, r) {
        ctx.beginPath();
        ctx.moveTo(x + r, y);
        ctx.lineTo(x + w - r, y); ctx.arcTo(x + w, y, x + w, y + r, r);
        ctx.lineTo(x + w, y + h - r); ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
        ctx.lineTo(x + r, y + h); ctx.arcTo(x, y + h, x, y + h - r, r);
        ctx.lineTo(x, y + r); ctx.arcTo(x, y, x + r, y, r);
        ctx.closePath();
    }
    function lg(ctx, x0, y0, x1, y1, stops) {
        var g = ctx.createLinearGradient(x0, y0, x1, y1);
        stops.forEach(function (s) { g.addColorStop(s[0], s[1]); });
        return g;
    }
    function fillPoly(ctx, pts, fill) {
        ctx.beginPath();
        pts.forEach(function (p, i) { i === 0 ? ctx.moveTo(p[0], p[1]) : ctx.lineTo(p[0], p[1]); });
        ctx.closePath();
        if (fill) ctx.fillStyle = fill;
        ctx.fill();
    }
    function strokePoly(ctx, pts, color, lw) {
        ctx.beginPath();
        pts.forEach(function (p, i) { i === 0 ? ctx.moveTo(p[0], p[1]) : ctx.lineTo(p[0], p[1]); });
        ctx.closePath();
        ctx.strokeStyle = color; ctx.lineWidth = lw || 1.5; ctx.stroke();
    }
    function stitchLine(ctx, x1, y1, x2, y2, color, lw) {
        ctx.save();
        ctx.strokeStyle = color; ctx.lineWidth = lw || 1.2;
        ctx.setLineDash([5, 4]);
        ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
        ctx.restore();
    }
    function seamCurve(ctx, x1, y1, cx, cy, x2, y2, color, lw) {
        ctx.save();
        ctx.strokeStyle = color; ctx.lineWidth = lw || 1.6;
        ctx.beginPath(); ctx.moveTo(x1, y1); ctx.quadraticCurveTo(cx, cy, x2, y2); ctx.stroke();
        ctx.restore();
    }
    function vignette(ctx, w, h, strength) {
        var g = ctx.createRadialGradient(w / 2, h * 0.46, Math.min(w, h) * 0.36, w / 2, h * 0.5, Math.max(w, h) * 0.78);
        g.addColorStop(0, 'rgba(0,0,0,0)');
        g.addColorStop(0.68, 'rgba(0,0,0,0)');
        g.addColorStop(1, 'rgba(0,0,0,' + strength + ')');
        ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    }
    function interiorPalette(vehicle) {
        var schemes = [
            /* charcoal / espresso leather */
            { seatLight: '#57493f', seatMid: '#3b322c', seatDark: '#26211e', seam: '#c8a887',
              shell: '#1c1917', dashTop: '#2b2624', dashMid: '#3a332f', dashLow: '#211d1b',
              trim: '#9c8b76', headliner: '#8f8a84', headlinerDark: '#6f6a65', door: '#2e2926', carpet: '#171412' },
            /* tan / black two-tone */
            { seatLight: '#d9bd95', seatMid: '#bd9c71', seatDark: '#967950', seam: '#e8d5b5',
              shell: '#241f1d', dashTop: '#2b2725', dashMid: '#bfa07c', dashLow: '#37302b',
              trim: '#d8c8ab', headliner: '#ded4c3', headlinerDark: '#bdb09c', door: '#332d29', carpet: '#1b1816' },
            /* light grey / off-white */
            { seatLight: '#e3e0da', seatMid: '#c4c0b9', seatDark: '#a09c95', seam: '#8f8a82',
              shell: '#3c3a37', dashTop: '#2e2c2a', dashMid: '#4a4743', dashLow: '#262422',
              trim: '#cfccc4', headliner: '#e9e7e2', headlinerDark: '#c9c6c0', door: '#35322f', carpet: '#1d1c1b' }
        ];
        var s = (vehicle && vehicle.slug) || '', hash = 0, i;
        for (i = 0; i < s.length; i++) hash = ((hash << 5) - hash + s.charCodeAt(i)) | 0;
        if (vehicle && (vehicle.isCommercial || vehicle.vehicleClass === 'lorry_truck' || vehicle.vehicleClass === 'bus_coach')) return schemes[0];
        if (vehicle && vehicle.isVintage) return schemes[1];
        return schemes[Math.abs(hash) % schemes.length];
    }
    function drawHeadrest(ctx, cx, topY, wS, hS, pal) {
        ctx.fillStyle = pal.shell;
        ctx.fillRect(cx - wS * 0.17, topY + hS * 0.82, wS * 0.06, hS * 0.26);
        ctx.fillRect(cx + wS * 0.11, topY + hS * 0.82, wS * 0.06, hS * 0.26);
        rr(ctx, cx - wS / 2, topY, wS, hS, Math.min(wS * 0.38, hS * 0.48));
        ctx.fillStyle = lg(ctx, 0, topY, 0, topY + hS, [[0, pal.seatLight], [0.55, pal.seatMid], [1, pal.seatDark]]);
        ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,0.30)'; ctx.lineWidth = Math.max(1.2, hS * 0.04); ctx.stroke();
        ctx.save(); ctx.strokeStyle = pal.seam; ctx.globalAlpha = 0.75; ctx.lineWidth = 1.1;
        ctx.setLineDash([4, 3]);
        rr(ctx, cx - wS / 2 + wS * 0.09, topY + hS * 0.14, wS * 0.82, hS * 0.72, Math.min(wS * 0.3, hS * 0.4)); ctx.stroke();
        ctx.restore();
    }
    function drawSeatBack(ctx, cx, baseY, wS, hS, pal, opts) {
        opts = opts || {};
        var x0 = cx - wS / 2, x1 = cx + wS / 2, topY = baseY - hS, r = hS * 0.13;
        if (opts.headrest) drawHeadrest(ctx, cx, topY - hS * 0.27, wS * 0.46, hS * 0.27, pal);
        function bodyPath(inset) {
            var a = x0 + inset, b = x1 - inset, t = topY + inset * 0.4;
            ctx.beginPath();
            ctx.moveTo(a, baseY);
            ctx.lineTo(a + wS * 0.045, t + r * 1.7);
            ctx.quadraticCurveTo(a + wS * 0.07, t, a + wS * 0.2, t);
            ctx.lineTo(b - wS * 0.2, t);
            ctx.quadraticCurveTo(b - wS * 0.07, t, b - wS * 0.045, t + r * 1.7);
            ctx.lineTo(b, baseY);
            ctx.closePath();
        }
        bodyPath(0);
        ctx.fillStyle = lg(ctx, 0, topY, 0, baseY, [[0, pal.seatLight], [0.45, pal.seatMid], [1, pal.seatDark]]);
        ctx.fill();
        ctx.save(); bodyPath(0); ctx.clip();
        /* curvature shading: dark edges, soft centre highlight */
        ctx.fillStyle = lg(ctx, x0, 0, x1, 0, [[0, 'rgba(0,0,0,0.42)'], [0.22, 'rgba(0,0,0,0.06)'], [0.48, 'rgba(255,255,255,0.13)'], [0.78, 'rgba(0,0,0,0.05)'], [1, 'rgba(0,0,0,0.45)']]);
        ctx.fillRect(x0, topY - hS * 0.3, wS, hS * 1.35);
        if (opts.rear) {
            /* rigid back shell strip + map pocket (seen from behind) */
            ctx.fillStyle = pal.shell;
            ctx.fillRect(x0, topY, wS * 0.13, hS);
            ctx.fillRect(x1 - wS * 0.05, topY, wS * 0.05, hS);
            rr(ctx, cx - wS * 0.29, topY + hS * 0.52, wS * 0.58, hS * 0.36, hS * 0.04);
            ctx.fillStyle = 'rgba(0,0,0,0.16)'; ctx.fill();
            ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.lineWidth = 1.4; ctx.stroke();
            ctx.fillStyle = pal.shell;
            rr(ctx, cx - wS * 0.05, topY + hS * 0.3, wS * 0.1, hS * 0.05, 2); ctx.fill();
        } else {
            /* side bolsters */
            [0, 1].forEach(function (side) {
                var bx = side ? x1 - wS * 0.24 : x0 + wS * 0.03;
                ctx.beginPath();
                ctx.moveTo(bx, baseY);
                ctx.quadraticCurveTo(bx + (side ? -wS * 0.02 : wS * 0.09), topY + hS * 0.45, bx + (side ? wS * 0.03 : wS * 0.12), topY + hS * 0.16);
                ctx.lineTo(bx + (side ? wS * 0.21 : wS * 0.12), topY + hS * 0.16);
                ctx.quadraticCurveTo(bx + (side ? wS * 0.14 : wS * 0.2), topY + hS * 0.5, bx + (side ? wS * 0.24 : wS * 0.21), baseY);
                ctx.closePath();
                ctx.fillStyle = 'rgba(0,0,0,0.20)'; ctx.fill();
            });
        }
        ctx.restore();
        bodyPath(0);
        ctx.strokeStyle = 'rgba(0,0,0,0.30)'; ctx.lineWidth = Math.max(1.4, hS * 0.012); ctx.stroke();
        /* horizontal seams + stitching */
        [0.3, 0.52, 0.74].forEach(function (fr) {
            var y = topY + hS * fr;
            seamCurve(ctx, x0 + wS * 0.07, y, cx, y + hS * 0.035, x1 - wS * 0.07, y, 'rgba(0,0,0,0.28)', Math.max(1.2, hS * 0.008));
            ctx.save(); ctx.strokeStyle = pal.seam; ctx.globalAlpha = 0.55; ctx.lineWidth = 1.1; ctx.setLineDash([5, 4]);
            ctx.beginPath(); ctx.moveTo(x0 + wS * 0.1, y + hS * 0.022);
            ctx.quadraticCurveTo(cx, y + hS * 0.055, x1 - wS * 0.1, y + hS * 0.022); ctx.stroke(); ctx.restore();
        });
        ctx.save(); ctx.strokeStyle = pal.seam; ctx.globalAlpha = 0.6; ctx.lineWidth = 1.1; ctx.setLineDash([5, 4]);
        bodyPath(wS * 0.055); ctx.stroke(); ctx.restore();
    }
    function drawCushion(ctx, cx, frontY, wS, hS, pal, skew) {
        skew = skew || 0;
        var backY = frontY - hS, fL = cx - wS / 2, fR = cx + wS / 2;
        var bL = cx - wS * 0.36 + skew, bR = cx + wS * 0.36 + skew, lipY = frontY - hS * 0.3;
        /* front skirt below the lip */
        fillPoly(ctx, [[fL + wS * 0.015, lipY], [fR - wS * 0.015, lipY], [fR - wS * 0.05, frontY + hS * 0.34], [fL + wS * 0.05, frontY + hS * 0.34]], pal.seatDark);
        ctx.beginPath();
        ctx.moveTo(bL, backY); ctx.lineTo(bR, backY);
        ctx.lineTo(fR, lipY);
        ctx.quadraticCurveTo(cx, frontY + hS * 0.14, fL, lipY);
        ctx.closePath();
        ctx.fillStyle = lg(ctx, 0, backY, 0, frontY, [[0, pal.seatLight], [0.55, pal.seatMid], [1, pal.seatDark]]);
        ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,0.32)'; ctx.lineWidth = Math.max(1.2, hS * 0.05); ctx.stroke();
        /* shading wedge on the outer side + panel seams */
        ctx.fillStyle = 'rgba(0,0,0,0.13)';
        fillPoly(ctx, [[bR, backY], [fR, lipY], [cx + wS * 0.05, frontY], [cx + wS * 0.1 + skew, backY + hS * 0.4]], null);
        stitchLine(ctx, cx - wS * 0.13 + skew, backY + 2, cx - wS * 0.2, lipY, pal.seam, 1.2);
        stitchLine(ctx, cx + wS * 0.13 + skew, backY + 2, cx + wS * 0.2, lipY, pal.seam, 1.2);
        seamCurve(ctx, fL + wS * 0.04, lipY - hS * 0.16, cx, lipY - hS * 0.02, fR - wS * 0.04, lipY - hS * 0.16, 'rgba(0,0,0,0.22)', 1.4);
    }
    function drawWheel(ctx, cx, cy, r, accent, squash) {
        squash = squash || 1;
        /* column shadow behind the wheel */
        ctx.fillStyle = 'rgba(0,0,0,0.35)';
        ctx.beginPath(); ctx.ellipse(cx + r * 0.12 * squash, cy + r * 0.34, r * squash * 0.92, r * 0.42, 0, 0, Math.PI * 2); ctx.fill();
        ctx.save();
        ctx.translate(cx, cy); ctx.scale(squash, 1);
        ctx.strokeStyle = '#14171b'; ctx.lineWidth = r * 0.17;
        ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.stroke();
        ctx.strokeStyle = 'rgba(200,212,224,0.20)'; ctx.lineWidth = r * 0.06;
        ctx.beginPath(); ctx.arc(0, 0, r - r * 0.045, Math.PI * 1.12, Math.PI * 1.72); ctx.stroke();
        /* spokes */
        ctx.strokeStyle = '#232830'; ctx.lineWidth = r * 0.13; ctx.lineCap = 'round';
        [[-1, 0.05], [1, 0.05], [0, 1]].forEach(function (d) {
            ctx.beginPath();
            ctx.moveTo(d[0] * r * 0.24, d[1] * r * 0.24);
            ctx.lineTo(d[0] * r * 0.9, d[1] * r * 0.9);
            ctx.stroke();
        });
        /* switch pods on the horizontal spokes */
        ctx.fillStyle = '#262c34';
        rr(ctx, -r * 0.78, -r * 0.16, r * 0.34, r * 0.3, r * 0.06); ctx.fill();
        rr(ctx, r * 0.44, -r * 0.16, r * 0.34, r * 0.3, r * 0.06); ctx.fill();
        /* hub */
        var hg = ctx.createRadialGradient(-r * 0.1, -r * 0.12, r * 0.05, 0, 0, r * 0.36);
        hg.addColorStop(0, '#3a424c'); hg.addColorStop(1, '#171c22');
        ctx.fillStyle = hg;
        ctx.beginPath(); ctx.arc(0, 0, r * 0.34, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = accent; ctx.globalAlpha = 0.65; ctx.lineWidth = Math.max(1.1, r * 0.028);
        ctx.beginPath(); ctx.arc(0, 0, r * 0.34, 0, Math.PI * 2); ctx.stroke();
        ctx.globalAlpha = 1;
        ctx.fillStyle = '#0e1216';
        ctx.beginPath(); ctx.arc(0, 0, r * 0.12, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = accent; ctx.globalAlpha = 0.8;
        ctx.beginPath(); ctx.arc(0, 0, r * 0.045, 0, Math.PI * 2); ctx.fill();
        ctx.globalAlpha = 1;
        ctx.restore();
    }
    function drawScreen(ctx, x, y, w, h, night) {
        rr(ctx, x, y, w, h, Math.min(w, h) * 0.06);
        ctx.fillStyle = '#05070a'; ctx.fill();
        ctx.strokeStyle = '#4a5563'; ctx.lineWidth = Math.max(1.2, h * 0.02); ctx.stroke();
        var ix = x + w * 0.035, iy = y + h * 0.06, iw = w * 0.93, ih = h * 0.88, mw = iw * 0.57;
        rr(ctx, ix, iy, iw, ih, 3); ctx.save(); ctx.clip();
        /* map pane */
        ctx.fillStyle = lg(ctx, ix, iy, ix, iy + ih, night ? [[0, '#17323e'], [1, '#0e222c']] : [[0, '#8fc3d4'], [0.6, '#6fa8bc'], [1, '#57879b']]);
        ctx.fillRect(ix, iy, mw, ih);
        ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = Math.max(1, h * 0.02);
        ctx.beginPath();
        ctx.moveTo(ix + mw * 0.08, iy + ih * 0.82);
        ctx.quadraticCurveTo(ix + mw * 0.42, iy + ih * 0.5, ix + mw * 0.62, iy + ih * 0.52);
        ctx.quadraticCurveTo(ix + mw * 0.8, iy + ih * 0.54, ix + mw * 0.94, iy + ih * 0.3);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(255,255,255,0.4)';
        ctx.beginPath();
        ctx.moveTo(ix + mw * 0.3, iy + ih * 1.02);
        ctx.lineTo(ix + mw * 0.46, iy + ih * 0.34);
        ctx.stroke();
        ctx.fillStyle = 'rgba(255,209,92,0.95)';
        ctx.beginPath(); ctx.arc(ix + mw * 0.62, iy + ih * 0.52, Math.max(2, h * 0.035), 0, Math.PI * 2); ctx.fill();
        /* vehicle pane */
        ctx.fillStyle = night ? '#1a2129' : '#39424c';
        ctx.fillRect(ix + mw, iy, iw - mw, ih);
        var cxp = ix + mw + (iw - mw) * 0.5, cyp = iy + ih * 0.52, cw = (iw - mw) * 0.72;
        ctx.fillStyle = '#c7d2dc';
        rr(ctx, cxp - cw / 2, cyp - ih * 0.05, cw, ih * 0.16, ih * 0.05); ctx.fill();
        rr(ctx, cxp - cw * 0.3, cyp - ih * 0.19, cw * 0.6, ih * 0.16, ih * 0.06); ctx.fill();
        ctx.fillStyle = '#11161c';
        ctx.beginPath(); ctx.arc(cxp - cw * 0.28, cyp + ih * 0.12, ih * 0.07, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(cxp + cw * 0.28, cyp + ih * 0.12, ih * 0.07, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.16)';
        ctx.fillRect(ix + mw + iw * 0.03, iy + ih * 0.08, iw * 0.2, ih * 0.07);
        ctx.fillRect(ix + mw + iw * 0.03, iy + ih * 0.2, iw * 0.14, ih * 0.06);
        /* bottom icon bar + glare */
        ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.fillRect(ix, iy + ih * 0.92, iw, ih * 0.08);
        ctx.fillStyle = 'rgba(160,210,230,0.85)';
        for (var i = 0; i < 6; i++) ctx.fillRect(ix + iw * (0.06 + i * 0.15), iy + ih * 0.945, iw * 0.07, ih * 0.035);
        ctx.fillStyle = 'rgba(255,255,255,0.07)';
        fillPoly(ctx, [[ix + iw * 0.08, iy + ih], [ix + iw * 0.42, iy], [ix + iw * 0.6, iy], [ix + iw * 0.26, iy + ih]], null);
        ctx.restore();
    }
    function drawShifter(ctx, cx, baseY, s, pal) {
        /* gated chrome plate */
        rr(ctx, cx - s * 0.42, baseY - s * 0.1, s * 0.84, s * 0.22, s * 0.07);
        ctx.fillStyle = lg(ctx, 0, baseY - s * 0.1, 0, baseY + s * 0.12, [[0, '#8d97a3'], [0.5, '#454e59'], [1, '#20262e']]);
        ctx.fill(); ctx.strokeStyle = '#aeb8c4'; ctx.lineWidth = Math.max(1, s * 0.02); ctx.stroke();
        /* leather boot with fold lines */
        fillPoly(ctx, [[cx - s * 0.26, baseY - s * 0.52], [cx + s * 0.26, baseY - s * 0.52], [cx + s * 0.4, baseY + s * 0.02], [cx - s * 0.4, baseY + s * 0.02]],
            lg(ctx, 0, baseY - s * 0.52, 0, baseY, [[0, '#3d444e'], [1, '#191d23']]));
        ctx.strokeStyle = 'rgba(255,255,255,0.16)'; ctx.lineWidth = Math.max(1, s * 0.018);
        [-0.11, 0, 0.11].forEach(function (fx) {
            ctx.beginPath();
            ctx.moveTo(cx + fx * s, baseY - s * 0.5);
            ctx.quadraticCurveTo(cx + fx * s * 1.5, baseY - s * 0.24, cx + fx * s * 2.1, baseY);
            ctx.stroke();
        });
        /* knob */
        ctx.fillStyle = lg(ctx, cx - s * 0.2, baseY - s * 0.98, cx + s * 0.2, baseY - s * 0.5, [[0, '#5a636e'], [0.45, '#2b3138'], [1, '#14181e']]);
        ctx.beginPath(); ctx.ellipse(cx, baseY - s * 0.68, s * 0.27, s * 0.24, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.28)';
        ctx.beginPath(); ctx.ellipse(cx - s * 0.09, baseY - s * 0.76, s * 0.09, s * 0.08, -0.3, 0, Math.PI * 2); ctx.fill();
    }
    function drawVent(ctx, x, y, w, h) {
        rr(ctx, x, y, w, h, h * 0.28);
        ctx.fillStyle = '#101317'; ctx.fill();
        ctx.strokeStyle = '#7d8894'; ctx.lineWidth = Math.max(1, h * 0.06); ctx.stroke();
        ctx.strokeStyle = 'rgba(200,212,224,0.5)'; ctx.lineWidth = Math.max(1, h * 0.05);
        for (var i = 1; i <= 2; i++) {
            ctx.beginPath(); ctx.moveTo(x + w * 0.12, y + h * (0.3 + i * 0.22)); ctx.lineTo(x + w * 0.88, y + h * (0.3 + i * 0.22)); ctx.stroke();
        }
    }
    function sheen(ctx, x, y, w, h, alpha) {
        ctx.save();
        ctx.fillStyle = lg(ctx, x, y, x + w, y + h, [[0, 'rgba(255,255,255,0)'], [0.45, 'rgba(255,255,255,' + alpha + ')'], [1, 'rgba(255,255,255,0)']]);
        ctx.fillRect(x, y, w, h);
        ctx.restore();
    }

    /* --- Passenger-side interior: across the cabin to the passenger
       door/seat/glovebox (driver's wheel cropped at the far edge) --- */
    function paintPassengerSide(ctx, w, h, vehicle, pal, night, accent) {
        /* soft-focus scenery outside the passenger glass */
        ctx.fillStyle = lg(ctx, 0, 0, 0, h, night ? [[0, '#27333f'], [0.5, '#39434d'], [1, '#20262c']] : [[0, '#c8d6ce'], [0.45, '#aebfae'], [1, '#5c6658']]);
        ctx.fillRect(0, 0, w, h);
        ctx.save();
        if ('filter' in ctx) ctx.filter = 'blur(6px)';
        ctx.fillStyle = night ? 'rgba(150,170,190,0.20)' : 'rgba(210,220,214,0.55)';
        [[0.62, 0.0, 0.1, 0.3], [0.76, 0.0, 0.07, 0.22], [0.88, 0.0, 0.09, 0.28]].forEach(function (b) {
            ctx.fillRect(w * b[0], h * b[1], w * b[2], h * b[3]);
        });
        ctx.fillStyle = night ? 'rgba(60,90,70,0.4)' : 'rgba(96,128,84,0.55)';
        [[0.68, 0.1, 0.09], [0.8, 0.05, 0.07], [0.91, 0.11, 0.08]].forEach(function (t) {
            ctx.beginPath(); ctx.arc(w * t[0], h * t[1], w * t[2] * 0.55, 0, Math.PI * 2); ctx.fill();
        });
        ctx.restore();

        /* roof rail + far (driver) A-pillar sliver */
        fillPoly(ctx, [[0, 0], [w, 0], [w, h * 0.045], [w * 0.45, h * 0.09], [0, h * 0.06]], pal.shell);
        fillPoly(ctx, [[0, h * 0.07], [w * 0.075, h * 0.1], [w * 0.055, h * 0.54], [0, h * 0.51]], pal.headlinerDark);
        /* windshield band, top-left to centre */
        fillPoly(ctx, [[w * 0.06, h * 0.05], [w * 0.54, h * 0.015], [w * 0.52, h * 0.185], [w * 0.07, h * 0.165]],
            lg(ctx, 0, 0, 0, h * 0.23, night ? [[0, '#31414f'], [1, '#1c242e']] : [[0, '#d9e6ec'], [1, '#9db4be']]));

        /* passenger door panel (right, perspective quad) */
        var doorPts = [[w * 0.545, h * 0.295], [w * 0.965, h * 0.185], [w * 0.97, h * 0.66], [w * 0.59, h * 0.6]];
        fillPoly(ctx, doorPts, lg(ctx, 0, h * 0.18, 0, h * 0.66, [[0, pal.shell], [0.55, pal.dashLow], [1, '#100e0d']]));
        strokePoly(ctx, doorPts, 'rgba(0,0,0,0.55)', 2);
        fillPoly(ctx, [[w * 0.545, h * 0.47], [w * 0.965, h * 0.42], [w * 0.967, h * 0.475], [w * 0.55, h * 0.52]], 'rgba(0,0,0,0.35)');
        ctx.strokeStyle = pal.trim; ctx.lineWidth = Math.max(1.4, h * 0.006);
        ctx.beginPath(); ctx.moveTo(w * 0.6, h * 0.37); ctx.lineTo(w * 0.92, h * 0.295); ctx.stroke();
        rr(ctx, w * 0.835, h * 0.295, w * 0.072, h * 0.032, h * 0.012);
        ctx.fillStyle = lg(ctx, 0, h * 0.295, 0, h * 0.327, [[0, '#b9c2cc'], [1, '#5d6773']]); ctx.fill();
        ctx.fillStyle = 'rgba(0,0,0,0.4)';
        ctx.beginPath(); ctx.ellipse(w * 0.87, h * 0.56, w * 0.052, h * 0.045, -0.1, 0, Math.PI * 2); ctx.fill();
        fillPoly(ctx, [[w * 0.56, h * 0.56], [w * 0.96, h * 0.58], [w * 0.965, h * 0.64], [w * 0.57, h * 0.6]], 'rgba(0,0,0,0.3)');
        stitchLine(ctx, w * 0.56, h * 0.34, w * 0.95, h * 0.24, pal.seam, 1.2);
        /* passenger A-pillar + mirror */
        fillPoly(ctx, [[w * 0.945, h * 0.03], [w, 0], [w, h * 0.36], [w * 0.958, h * 0.3]],
            lg(ctx, w * 0.94, 0, w, h * 0.36, [[0, pal.headlinerDark], [1, pal.shell]]));
        ctx.fillStyle = '#1b1e22';
        rr(ctx, w * 0.858, h * 0.14, w * 0.1, h * 0.11, h * 0.02); ctx.fill();
        rr(ctx, w * 0.87, h * 0.153, w * 0.074, h * 0.084, h * 0.014);
        ctx.fillStyle = lg(ctx, 0, h * 0.153, 0, h * 0.237, night ? [[0, '#33414f'], [1, '#1c242e']] : [[0, '#c3d5dd'], [0.6, '#8fa5b2'], [1, '#5f7482']]);
        ctx.fill();

        /* dashboard with glovebox + passenger vent; centre screen */
        fillPoly(ctx, [[w * 0.26, h * 0.255], [w * 0.97, h * 0.3], [w * 0.97, h * 0.48], [w * 0.42, h * 0.44], [w * 0.3, h * 0.35]],
            lg(ctx, w * 0.3, h * 0.25, w, h * 0.48, [[0, pal.dashTop], [0.4, pal.dashMid], [1, pal.dashLow]]));
        fillPoly(ctx, [[w * 0.28, h * 0.44], [w * 0.97, h * 0.48], [w * 0.97, h * 0.525], [w * 0.3, h * 0.485]], 'rgba(0,0,0,0.35)');
        ctx.strokeStyle = pal.trim; ctx.lineWidth = Math.max(1.3, h * 0.005);
        ctx.beginPath(); ctx.moveTo(w * 0.34, h * 0.335); ctx.lineTo(w * 0.95, h * 0.375); ctx.stroke();
        drawVent(ctx, w * 0.79, h * 0.305, w * 0.078, h * 0.062);
        ctx.fillStyle = 'rgba(255,255,255,0.045)';
        ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.lineWidth = 1.4;
        rr(ctx, w * 0.655, h * 0.37, w * 0.25, h * 0.1, h * 0.012); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#14171b';
        rr(ctx, w * 0.665, h * 0.38, w * 0.03, h * 0.016, 2); ctx.fill();
        ctx.fillStyle = '#0d1013';
        ctx.fillRect(w * 0.398, h * 0.205, w * 0.018, h * 0.05);
        drawScreen(ctx, w * 0.315, h * 0.115, w * 0.175, h * 0.145, night);

        /* far instrument binnacle + steering wheel cropped at left edge */
        ctx.fillStyle = '#101318';
        ctx.beginPath(); ctx.ellipse(w * 0.04, h * 0.33, w * 0.062, h * 0.08, -0.25, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = 'rgba(150,200,220,0.5)'; ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.arc(w * 0.045, h * 0.325, h * 0.042, Math.PI * 0.8, Math.PI * 2.0); ctx.stroke();
        fillPoly(ctx, [[w * 0.0, h * 0.335], [w * 0.13, h * 0.355], [w * 0.125, h * 0.42], [w * 0.0, h * 0.4]], '#14171b');
        drawWheel(ctx, w * 0.008, h * 0.37, h * 0.175, accent, 0.55);

        /* floor shadow */
        fillPoly(ctx, [[w * 0.16, h * 0.62], [w * 0.56, h * 0.58], [w * 0.62, h * 0.95], [w * 0.2, h * 0.98]], 'rgba(0,0,0,0.5)');

        /* centre console along the bottom-left, shifter far end */
        var conPts = [[-w * 0.02, h * 1.0], [w * 0.37, h * 1.0], [w * 0.51, h * 0.6], [w * 0.24, h * 0.6]];
        fillPoly(ctx, conPts, lg(ctx, 0, h * 0.6, 0, h, [[0, pal.seatDark], [1, '#100d0c']]));
        var conTop = [[w * 0.04, h * 0.98], [w * 0.31, h * 0.98], [w * 0.455, h * 0.63], [w * 0.27, h * 0.63]];
        fillPoly(ctx, conTop, lg(ctx, 0, h * 0.63, 0, h, [[0, pal.seatMid], [1, pal.seatDark]]));
        ctx.strokeStyle = '#a7b1bc'; ctx.lineWidth = Math.max(1.4, h * 0.005);
        ctx.beginPath(); ctx.moveTo(w * 0.265, h * 0.64); ctx.lineTo(w * 0.07, h * 0.94); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(w * 0.44, h * 0.65); ctx.lineTo(w * 0.29, h * 0.94); ctx.stroke();
        ctx.fillStyle = '#0c0e11';
        ctx.beginPath(); ctx.ellipse(w * 0.145, h * 0.845, w * 0.05, h * 0.05, 0.5, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#c22e2e';
        rr(ctx, w * 0.185, h * 0.665, w * 0.034, h * 0.03, 2); ctx.fill();
        ctx.save(); ctx.translate(w * 0.305, h * 0.765); ctx.scale(1, 0.62);
        ctx.fillStyle = lg(ctx, -w * 0.03, -h * 0.03, w * 0.03, h * 0.03, [[0, '#c3ccd5'], [1, '#5b656f']]);
        ctx.beginPath(); ctx.arc(0, 0, h * 0.032, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#232a31'; ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.arc(0, 0, h * 0.022, 0, Math.PI * 2); ctx.stroke();
        ctx.restore();
        drawShifter(ctx, w * 0.4, h * 0.66, h * 0.13, pal);

        /* driver seat (far side) mid-left, cropped back at left edge */
        drawSeatBack(ctx, -w * 0.012, h * 1.04, w * 0.29, h * 0.5, pal, { rear: false });
        drawCushion(ctx, w * 0.175, h * 0.71, w * 0.32, h * 0.1, pal, -w * 0.02);
        /* passenger seat: cushion mid-right + cropped seatback right edge */
        drawCushion(ctx, w * 0.735, h * 0.73, w * 0.38, h * 0.115, pal, w * 0.02);
        drawSeatBack(ctx, w * 1.015, h * 1.05, w * 0.3, h * 0.52, pal, { rear: false });
        sheen(ctx, w * 0.25, h * 0.62, w * 0.45, h * 0.38, 0.06);
        vignette(ctx, w, h, 0.42);
    }

    /* --- Engine bay: open bonnet, viewed from the front --- */
    function paintEngineBay(ctx, w, h, vehicle, pal, night, accent) {
        var body = (vehicle && vehicle.factoryColorHex) || '#7d8894';
        ctx.fillStyle = lg(ctx, 0, 0, 0, h, [[0, '#2a2f36'], [0.5, '#1e2229'], [1, '#14161a']]);
        ctx.fillRect(0, 0, w, h);
        /* raised bonnet underside */
        fillPoly(ctx, [[w * 0.07, 0], [w * 0.93, 0], [w * 0.82, h * 0.21], [w * 0.18, h * 0.21]],
            lg(ctx, 0, 0, 0, h * 0.21, [[0, '#3d434d'], [1, '#272c34']]));
        ctx.strokeStyle = 'rgba(255,255,255,0.07)'; ctx.lineWidth = 2;
        for (var i = 0; i <= 6; i++) {
            var tx = w * (0.2 + i * 0.1);
            ctx.beginPath(); ctx.moveTo(tx, 0); ctx.lineTo(w * 0.5 + (tx - w * 0.5) * 0.72, h * 0.21); ctx.stroke();
        }
        fillPoly(ctx, [[w * 0.3, h * 0.015], [w * 0.7, h * 0.015], [w * 0.66, h * 0.17], [w * 0.34, h * 0.17]], 'rgba(0,0,0,0.3)');
        /* bonnet struts */
        ctx.strokeStyle = '#9aa5b1'; ctx.lineWidth = Math.max(2, h * 0.006);
        ctx.beginPath(); ctx.moveTo(w * 0.17, h * 0.2); ctx.lineTo(w * 0.235, h * 0.42); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(w * 0.83, h * 0.2); ctx.lineTo(w * 0.765, h * 0.42); ctx.stroke();
        ctx.strokeStyle = '#14171b'; ctx.lineWidth = Math.max(3, h * 0.012);
        ctx.beginPath(); ctx.moveTo(w * 0.205, h * 0.3); ctx.lineTo(w * 0.235, h * 0.42); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(w * 0.795, h * 0.3); ctx.lineTo(w * 0.765, h * 0.42); ctx.stroke();
        /* bulkhead + bay cavity */
        ctx.fillStyle = '#12151a'; ctx.fillRect(w * 0.17, h * 0.225, w * 0.66, h * 0.045);
        fillPoly(ctx, [[w * 0.15, h * 0.25], [w * 0.85, h * 0.25], [w * 0.91, h * 0.8], [w * 0.09, h * 0.8]],
            lg(ctx, 0, h * 0.25, 0, h * 0.8, [[0, '#30363f'], [1, '#1e2229']]));
        /* inner wings in body colour */
        fillPoly(ctx, [[w * 0.09, h * 0.8], [w * 0.15, h * 0.25], [w * 0.245, h * 0.275], [w * 0.205, h * 0.8]], body);
        fillPoly(ctx, [[w * 0.91, h * 0.8], [w * 0.85, h * 0.25], [w * 0.755, h * 0.275], [w * 0.795, h * 0.8]], body);
        ctx.fillStyle = lg(ctx, w * 0.09, 0, w * 0.25, 0, [[0, 'rgba(0,0,0,0.30)'], [1, 'rgba(0,0,0,0)']]);
        ctx.fillRect(w * 0.09, h * 0.25, w * 0.16, h * 0.55);
        ctx.fillStyle = lg(ctx, w * 0.91, 0, w * 0.75, 0, [[0, 'rgba(0,0,0,0.30)'], [1, 'rgba(0,0,0,0)']]);
        ctx.fillRect(w * 0.75, h * 0.25, w * 0.16, h * 0.55);
        /* strut towers */
        [[0.185], [0.815]].forEach(function (sx) {
            var cx = w * sx[0], cy = h * 0.585;
            ctx.fillStyle = lg(ctx, 0, cy - h * 0.08, 0, cy + h * 0.08, [[0, '#3d444f'], [1, '#21252c']]);
            ctx.beginPath(); ctx.ellipse(cx, cy, w * 0.062, h * 0.078, 0, 0, Math.PI * 2); ctx.fill();
            ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.lineWidth = 1.6; ctx.stroke();
            ctx.fillStyle = '#15181d';
            ctx.beginPath(); ctx.ellipse(cx, cy, w * 0.034, h * 0.046, 0, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = '#8d97a3';
            for (var b = 0; b < 3; b++) {
                var ba = -0.6 + b * 2.1;
                ctx.beginPath(); ctx.arc(cx + Math.cos(ba) * w * 0.05, cy + Math.sin(ba) * h * 0.062, Math.max(1.6, h * 0.007), 0, Math.PI * 2); ctx.fill();
            }
            ctx.fillStyle = '#aeb8c4';
            ctx.beginPath(); ctx.arc(cx, cy, Math.max(2, h * 0.012), 0, Math.PI * 2); ctx.fill();
        });
        /* wiring loom along the bulkhead */
        ctx.strokeStyle = '#0f1216'; ctx.lineWidth = Math.max(3, h * 0.014); ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(w * 0.2, h * 0.285);
        ctx.quadraticCurveTo(w * 0.5, h * 0.325, w * 0.8, h * 0.285); ctx.stroke();
        ctx.strokeStyle = 'rgba(216,177,58,0.55)'; ctx.lineWidth = Math.max(1.2, h * 0.004);
        ctx.beginPath(); ctx.moveTo(w * 0.22, h * 0.295);
        ctx.quadraticCurveTo(w * 0.5, h * 0.335, w * 0.78, h * 0.295); ctx.stroke();
        /* engine block + cover */
        fillPoly(ctx, [[w * 0.35, h * 0.36], [w * 0.65, h * 0.36], [w * 0.67, h * 0.71], [w * 0.33, h * 0.71]],
            lg(ctx, 0, h * 0.36, 0, h * 0.71, [[0, '#454d5a'], [1, '#232730']]));
        ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.lineWidth = 1.4;
        [0.45, 0.55, 0.65].forEach(function (fy) {
            ctx.beginPath(); ctx.moveTo(w * 0.345, h * fy); ctx.lineTo(w * 0.655, h * fy); ctx.stroke();
        });
        fillPoly(ctx, [[w * 0.385, h * 0.295], [w * 0.615, h * 0.295], [w * 0.637, h * 0.52], [w * 0.363, h * 0.52]],
            lg(ctx, 0, h * 0.295, 0, h * 0.52, [[0, '#5d6878'], [0.5, '#3f4754'], [1, '#2b313b']]));
        strokePoly(ctx, [[w * 0.385, h * 0.295], [w * 0.615, h * 0.295], [w * 0.637, h * 0.52], [w * 0.363, h * 0.52]], 'rgba(0,0,0,0.55)', 1.8);
        ctx.strokeStyle = 'rgba(255,255,255,0.10)'; ctx.lineWidth = 2;
        [0.36, 0.415, 0.47].forEach(function (fy) {
            ctx.beginPath();
            ctx.moveTo(w * (0.5 - (fy - 0.295) * 0.22), h * fy);
            ctx.lineTo(w * (0.5 + (fy - 0.295) * 0.22), h * fy);
            ctx.stroke();
        });
        ctx.globalAlpha = 0.5; ctx.fillStyle = accent;
        fillPoly(ctx, [[w * 0.4, h * 0.332], [w * 0.6, h * 0.332], [w * 0.606, h * 0.354], [w * 0.394, h * 0.354]], null);
        ctx.globalAlpha = 1;
        /* oil filler cap */
        ctx.fillStyle = '#101216';
        ctx.beginPath(); ctx.arc(w * 0.578, h * 0.405, h * 0.023, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#4a525e'; ctx.lineWidth = 1.4; ctx.stroke();
        ctx.fillStyle = '#d8b13a';
        ctx.beginPath(); ctx.arc(w * 0.578, h * 0.405, h * 0.009, 0, Math.PI * 2); ctx.fill();
        /* intake pipe to airbox */
        ctx.strokeStyle = '#1e2229'; ctx.lineWidth = h * 0.052; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(w * 0.395, h * 0.39);
        ctx.quadraticCurveTo(w * 0.28, h * 0.4, w * 0.25, h * 0.44); ctx.stroke();
        ctx.strokeStyle = 'rgba(255,255,255,0.16)'; ctx.lineWidth = h * 0.016;
        ctx.beginPath(); ctx.moveTo(w * 0.39, h * 0.375);
        ctx.quadraticCurveTo(w * 0.285, h * 0.385, w * 0.255, h * 0.425); ctx.stroke();
        ctx.strokeStyle = '#8d97a3'; ctx.lineWidth = Math.max(2, h * 0.01);
        ctx.beginPath(); ctx.moveTo(w * 0.368, h * 0.365); ctx.lineTo(w * 0.36, h * 0.42); ctx.stroke();
        /* airbox */
        rr(ctx, w * 0.175, h * 0.345, w * 0.135, h * 0.19, h * 0.02);
        ctx.fillStyle = lg(ctx, 0, h * 0.345, 0, h * 0.535, [[0, '#3b424d'], [1, '#242932']]); ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.lineWidth = 1.6; ctx.stroke();
        ctx.strokeStyle = 'rgba(255,255,255,0.12)';
        ctx.beginPath(); ctx.moveTo(w * 0.17, h * 0.43); ctx.lineTo(w * 0.315, h * 0.43); ctx.stroke();
        ctx.fillStyle = '#12151a';
        ctx.beginPath(); ctx.ellipse(w * 0.205, h * 0.378, w * 0.027, h * 0.032, 0, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#4a525e'; ctx.stroke();
        /* battery */
        rr(ctx, w * 0.705, h * 0.385, w * 0.135, h * 0.2, h * 0.015);
        ctx.fillStyle = lg(ctx, 0, h * 0.385, 0, h * 0.585, [[0, '#353c46'], [1, '#1e232b']]); ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,0.55)'; ctx.lineWidth = 1.6; ctx.stroke();
        rr(ctx, w * 0.72, h * 0.462, w * 0.098, h * 0.088, 3);
        ctx.fillStyle = 'rgba(207,212,218,0.88)'; ctx.fill();
        ctx.strokeStyle = 'rgba(20,24,30,0.7)'; ctx.lineWidth = 1.4;
        [0.485, 0.51, 0.535].forEach(function (fy) {
            ctx.beginPath(); ctx.moveTo(w * 0.732, h * fy); ctx.lineTo(w * 0.806, h * fy); ctx.stroke();
        });
        ctx.fillStyle = '#b3271e';
        ctx.beginPath(); ctx.arc(w * 0.722, h * 0.402, h * 0.018, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#c7d2dc';
        ctx.beginPath(); ctx.arc(w * 0.722, h * 0.402, h * 0.008, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#101216';
        ctx.beginPath(); ctx.arc(w * 0.812, h * 0.402, h * 0.018, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#6b7683'; ctx.stroke();
        /* fluid reservoirs */
        rr(ctx, w * 0.252, h * 0.66, w * 0.09, h * 0.11, h * 0.015);
        ctx.fillStyle = 'rgba(170,200,215,0.62)'; ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 1.3; ctx.stroke();
        ctx.fillStyle = 'rgba(90,150,180,0.55)';
        ctx.fillRect(w * 0.26, h * 0.715, w * 0.074, h * 0.047);
        rr(ctx, w * 0.278, h * 0.638, w * 0.038, h * 0.028, 3);
        ctx.fillStyle = '#3a6ea5'; ctx.fill();
        rr(ctx, w * 0.672, h * 0.668, w * 0.08, h * 0.102, h * 0.015);
        ctx.fillStyle = 'rgba(200,210,215,0.32)'; ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.3)'; ctx.stroke();
        rr(ctx, w * 0.697, h * 0.646, w * 0.032, h * 0.026, 3);
        ctx.fillStyle = '#15181d'; ctx.fill();
        /* slam panel + latch + headlight inner corners */
        fillPoly(ctx, [[w * 0.07, h * 0.8], [w * 0.93, h * 0.8], [w * 0.97, h * 0.95], [w * 0.03, h * 0.95]],
            lg(ctx, 0, h * 0.8, 0, h * 0.95, [[0, body], [1, '#191d23']]));
        ctx.fillStyle = lg(ctx, 0, h * 0.86, 0, h * 0.95, [[0, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,0.45)']]);
        ctx.fillRect(0, h * 0.86, w, h * 0.09);
        rr(ctx, w * 0.464, h * 0.842, w * 0.072, h * 0.046, 4);
        ctx.fillStyle = lg(ctx, 0, h * 0.842, 0, h * 0.888, [[0, '#b9c2cc'], [1, '#5d6773']]); ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.stroke();
        rr(ctx, w * 0.605, h * 0.858, w * 0.075, h * 0.044, 3);
        ctx.fillStyle = 'rgba(216,177,58,0.75)'; ctx.fill();
        ctx.strokeStyle = 'rgba(20,24,30,0.65)'; ctx.lineWidth = 1.2;
        [0.868, 0.885].forEach(function (fy) {
            ctx.beginPath(); ctx.moveTo(w * 0.61, h * fy); ctx.lineTo(w * 0.678, h * fy); ctx.stroke();
        });
        [[0.118], [0.882]].forEach(function (hx) {
            ctx.fillStyle = lg(ctx, 0, h * 0.83, 0, h * 0.9, [[0, '#d7e5ec'], [1, '#7e93a3']]);
            ctx.beginPath(); ctx.ellipse(w * hx[0], h * 0.868, w * 0.068, h * 0.036, 0, 0, Math.PI * 2); ctx.fill();
            ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.stroke();
            ctx.fillStyle = '#39434e';
            ctx.beginPath(); ctx.arc(w * hx[0], h * 0.868, h * 0.016, 0, Math.PI * 2); ctx.fill();
        });
        vignette(ctx, w, h, 0.42);
    }

    /* --- Boot space: open tailgate/boot, viewed from behind --- */
    function paintBootSpace(ctx, w, h, vehicle, pal, night, accent) {
        var body = (vehicle && vehicle.factoryColorHex) || '#7d8894';
        ctx.fillStyle = lg(ctx, 0, 0, 0, h, [[0, '#26282c'], [0.5, '#181818'], [1, '#100f0e']]);
        ctx.fillRect(0, 0, w, h);
        /* raised boot lid underside + handle */
        fillPoly(ctx, [[w * 0.13, 0], [w * 0.87, 0], [w * 0.79, h * 0.24], [w * 0.21, h * 0.24]],
            lg(ctx, 0, 0, 0, h * 0.24, [[0, '#31353d'], [1, '#1e2126']]));
        fillPoly(ctx, [[w * 0.24, h * 0.02], [w * 0.76, h * 0.02], [w * 0.715, h * 0.19], [w * 0.285, h * 0.19]], 'rgba(0,0,0,0.28)');
        ctx.strokeStyle = 'rgba(255,255,255,0.08)'; ctx.lineWidth = 2;
        [0.08, 0.13].forEach(function (fy) {
            ctx.beginPath(); ctx.moveTo(w * 0.24, h * fy); ctx.lineTo(w * 0.76, h * fy); ctx.stroke();
        });
        rr(ctx, w * 0.448, h * 0.168, w * 0.104, h * 0.036, h * 0.012);
        ctx.fillStyle = '#101216'; ctx.fill();
        ctx.strokeStyle = '#8d97a3'; ctx.lineWidth = 1.4; ctx.stroke();
        /* gas struts */
        ctx.strokeStyle = '#a7b1bc'; ctx.lineWidth = Math.max(2, h * 0.006);
        ctx.beginPath(); ctx.moveTo(w * 0.205, h * 0.225); ctx.lineTo(w * 0.262, h * 0.43); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(w * 0.795, h * 0.225); ctx.lineTo(w * 0.738, h * 0.43); ctx.stroke();
        ctx.strokeStyle = '#14161a'; ctx.lineWidth = Math.max(3, h * 0.013);
        ctx.beginPath(); ctx.moveTo(w * 0.24, h * 0.33); ctx.lineTo(w * 0.262, h * 0.43); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(w * 0.76, h * 0.33); ctx.lineTo(w * 0.738, h * 0.43); ctx.stroke();
        /* rear seatbacks forming the front wall of the boot */
        fillPoly(ctx, [[w * 0.21, h * 0.265], [w * 0.79, h * 0.265], [w * 0.77, h * 0.47], [w * 0.23, h * 0.47]],
            lg(ctx, 0, h * 0.265, 0, h * 0.47, [[0, pal.seatLight], [0.55, pal.seatMid], [1, pal.seatDark]]));
        ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.moveTo(w * 0.5, h * 0.27); ctx.lineTo(w * 0.5, h * 0.465); ctx.stroke();
        stitchLine(ctx, w * 0.25, h * 0.3, w * 0.75, h * 0.3, pal.seam, 1.2);
        stitchLine(ctx, w * 0.25, h * 0.44, w * 0.75, h * 0.44, pal.seam, 1.2);
        ctx.fillStyle = pal.shell;
        rr(ctx, w * 0.395, h * 0.295, w * 0.036, h * 0.032, 3); ctx.fill();
        rr(ctx, w * 0.569, h * 0.295, w * 0.036, h * 0.032, 3); ctx.fill();
        /* side walls + wheel-arch humps */
        fillPoly(ctx, [[w * 0.075, h * 0.35], [w * 0.21, h * 0.265], [w * 0.235, h * 0.47], [w * 0.145, h * 0.885], [w * 0.065, h * 0.9]],
            lg(ctx, w * 0.07, 0, w * 0.24, 0, [[0, pal.door], [1, '#151312']]));
        fillPoly(ctx, [[w * 0.925, h * 0.35], [w * 0.79, h * 0.265], [w * 0.765, h * 0.47], [w * 0.855, h * 0.885], [w * 0.935, h * 0.9]],
            lg(ctx, w * 0.93, 0, w * 0.76, 0, [[0, pal.door], [1, '#151312']]));
        ctx.fillStyle = 'rgba(0,0,0,0.27)';
        ctx.beginPath(); ctx.ellipse(w * 0.112, h * 0.72, w * 0.042, h * 0.105, 0, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.ellipse(w * 0.888, h * 0.72, w * 0.042, h * 0.105, 0, 0, Math.PI * 2); ctx.fill();
        /* boot courtesy light */
        rr(ctx, w * 0.132, h * 0.44, w * 0.034, h * 0.05, 3);
        ctx.fillStyle = '#ffd98a'; ctx.fill();
        ctx.fillStyle = 'rgba(255,217,138,0.20)';
        ctx.beginPath(); ctx.ellipse(w * 0.149, h * 0.465, w * 0.045, h * 0.07, 0, 0, Math.PI * 2); ctx.fill();
        /* cargo floor with panel seams, spare-well outline, strap, tie-downs */
        fillPoly(ctx, [[w * 0.23, h * 0.47], [w * 0.77, h * 0.47], [w * 0.885, h * 0.9], [w * 0.115, h * 0.9]],
            lg(ctx, 0, h * 0.47, 0, h * 0.9, [[0, pal.seatDark], [0.5, pal.carpet], [1, '#100e0d']]));
        ctx.strokeStyle = 'rgba(255,255,255,0.13)'; ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(w * 0.265, h * 0.525); ctx.lineTo(w * 0.735, h * 0.525);
        ctx.lineTo(w * 0.825, h * 0.855); ctx.lineTo(w * 0.175, h * 0.855);
        ctx.closePath(); ctx.stroke();
        ctx.save(); ctx.strokeStyle = pal.seam; ctx.globalAlpha = 0.5; ctx.lineWidth = 1.2; ctx.setLineDash([6, 5]);
        ctx.beginPath();
        ctx.moveTo(w * 0.29, h * 0.555); ctx.lineTo(w * 0.71, h * 0.555);
        ctx.lineTo(w * 0.79, h * 0.83); ctx.lineTo(w * 0.21, h * 0.83);
        ctx.closePath(); ctx.stroke(); ctx.restore();
        ctx.fillStyle = 'rgba(0,0,0,0.35)';
        ctx.beginPath(); ctx.ellipse(w * 0.5, h * 0.735, w * 0.16, h * 0.1, 0, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.14)'; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.ellipse(w * 0.5, h * 0.72, w * 0.155, h * 0.096, 0, 0, Math.PI * 2); ctx.stroke();
        rr(ctx, w * 0.468, h * 0.665, w * 0.064, h * 0.035, h * 0.012);
        ctx.fillStyle = '#1b1d20'; ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 1.2; ctx.stroke();
        ctx.fillStyle = '#9aa5b1';
        [[0.205, 0.555], [0.795, 0.555], [0.185, 0.835], [0.815, 0.835]].forEach(function (p) {
            ctx.save(); ctx.translate(w * p[0], h * p[1]); ctx.rotate(0.6);
            ctx.fillRect(-w * 0.009, -h * 0.011, w * 0.018, h * 0.022);
            ctx.restore();
        });
        /* rear threshold in body colour + scuff plate + taillight slivers */
        fillPoly(ctx, [[w * 0.05, h * 0.88], [w * 0.95, h * 0.88], [w * 0.98, h * 1.0], [w * 0.02, h * 1.0]],
            lg(ctx, 0, h * 0.88, 0, h, [[0, body], [1, '#1b1e24']]));
        rr(ctx, 0, h * 0.845, w * 0.078, h * 0.072, 4);
        ctx.fillStyle = lg(ctx, 0, h * 0.845, 0, h * 0.917, [[0, '#c23b34'], [1, '#6e1b17']]); ctx.fill();
        rr(ctx, w * 0.922, h * 0.845, w * 0.078, h * 0.072, 4);
        ctx.fillStyle = lg(ctx, 0, h * 0.845, 0, h * 0.917, [[0, '#c23b34'], [1, '#6e1b17']]); ctx.fill();
        rr(ctx, w * 0.375, h * 0.912, w * 0.25, h * 0.048, 4);
        ctx.fillStyle = lg(ctx, 0, h * 0.912, 0, h * 0.96, [[0, '#aeb7c2'], [1, '#5d6773']]); ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,0.45)'; ctx.lineWidth = 1.3; ctx.stroke();
        ctx.strokeStyle = 'rgba(0,0,0,0.3)';
        [0.42, 0.47, 0.52, 0.57].forEach(function (fx) {
            ctx.beginPath(); ctx.moveTo(w * fx, h * 0.918); ctx.lineTo(w * fx, h * 0.954); ctx.stroke();
        });
        vignette(ctx, w, h, 0.38);
    }

    /* --- Driver & co-driver interior: diagonal wide cockpit from the
       passenger side (dash, screen, wheel, console, both front seats) --- */
    function paintCabinDiagonal(ctx, w, h, vehicle, pal, night, accent) {
        /* dark cabin ambience with a soft windshield view beyond */
        ctx.fillStyle = lg(ctx, 0, 0, 0, h, night ? [[0, '#14181e'], [1, '#0a0c0f']] : [[0, '#25282c'], [0.4, '#17191d'], [1, '#0d0e10']]);
        ctx.fillRect(0, 0, w, h);
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(w * 0.16, 0); ctx.lineTo(w * 0.84, 0);
        ctx.lineTo(w * 0.93, h * 0.27); ctx.lineTo(w * 0.07, h * 0.21);
        ctx.closePath(); ctx.clip();
        if ('filter' in ctx) ctx.filter = 'blur(3px)';
        ctx.fillStyle = lg(ctx, 0, 0, 0, h * 0.27, night ? [[0, '#2c3a48'], [1, '#1a232e']] : [[0, '#d3e2e8'], [0.6, '#aec2c2'], [1, '#8fa58f']]);
        ctx.fillRect(0, 0, w, h * 0.28);
        if (!night) {
            /* palm trunks + road furniture, softened by the blur */
            ctx.strokeStyle = 'rgba(122,102,78,0.8)'; ctx.lineWidth = Math.max(3, h * 0.014);
            [0.3, 0.44, 0.58, 0.72].forEach(function (fx) {
                ctx.beginPath(); ctx.moveTo(w * fx, h * 0.26); ctx.lineTo(w * (fx + 0.015), h * 0.02); ctx.stroke();
            });
            ctx.strokeStyle = 'rgba(96,128,84,0.75)'; ctx.lineWidth = Math.max(2, h * 0.008);
            [0.3, 0.44, 0.58, 0.72].forEach(function (fx) {
                for (var a = -2.6; a < -0.4; a += 0.55) {
                    ctx.beginPath();
                    ctx.moveTo(w * (fx + 0.015), h * 0.03);
                    ctx.quadraticCurveTo(w * (fx + 0.015 + Math.cos(a) * 0.045), h * (0.03 + Math.sin(a) * 0.05),
                        w * (fx + 0.015 + Math.cos(a) * 0.075), h * (0.03 + Math.sin(a) * 0.05) + h * 0.045);
                    ctx.stroke();
                }
            });
            ctx.fillStyle = '#7d8a94'; ctx.fillRect(0, h * 0.185, w, h * 0.085);
            ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.fillRect(0, h * 0.2, w, h * 0.008);
            ctx.fillStyle = '#c23b34';
            ctx.beginPath(); ctx.arc(w * 0.24, h * 0.145, h * 0.014, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = 'rgba(255,255,255,0.85)';
            ctx.beginPath(); ctx.arc(w * 0.24, h * 0.145, h * 0.006, 0, Math.PI * 2); ctx.fill();
        }
        ctx.restore();
        /* roof front edge + rear-view mirror */
        fillPoly(ctx, [[0, 0], [w, 0], [w, h * 0.035], [w * 0.8, h * 0.055], [w * 0.2, h * 0.04], [0, h * 0.05]], pal.shell);
        rr(ctx, w * 0.462, h * 0.018, w * 0.096, h * 0.052, h * 0.01);
        ctx.fillStyle = '#0e1114'; ctx.fill();
        rr(ctx, w * 0.467, h * 0.023, w * 0.086, h * 0.042, h * 0.008);
        ctx.fillStyle = night ? '#2b3844' : '#93a5ae'; ctx.fill();
        /* passenger A-pillar + side glass sliver, top-right */
        fillPoly(ctx, [[w * 0.9, 0], [w, h * 0.04], [w, h * 0.36], [w * 0.935, h * 0.24]], pal.headlinerDark);
        fillPoly(ctx, [[w * 0.945, h * 0.1], [w, h * 0.16], [w, h * 0.3], [w * 0.95, h * 0.22]], night ? '#22303c' : '#9db4be');

        /* dashboard sweep across the cabin */
        fillPoly(ctx, [[0, h * 0.205], [w, h * 0.265], [w, h * 0.54], [0, h * 0.45]],
            lg(ctx, 0, h * 0.2, 0, h * 0.54, [[0, pal.dashTop], [0.35, pal.dashMid], [0.75, pal.dashLow], [1, '#131518']]));
        ctx.strokeStyle = pal.trim; ctx.lineWidth = Math.max(1.4, h * 0.005);
        ctx.beginPath(); ctx.moveTo(w * 0.02, h * 0.375); ctx.lineTo(w * 0.98, h * 0.465); ctx.stroke();
        /* driver door sliver at the far left */
        fillPoly(ctx, [[0, h * 0.24], [w * 0.085, h * 0.28], [w * 0.095, h * 0.62], [0, h * 0.58]], pal.door);
        ctx.fillStyle = 'rgba(0,0,0,0.45)';
        ctx.beginPath(); ctx.ellipse(w * 0.04, h * 0.5, w * 0.028, h * 0.04, 0, 0, Math.PI * 2); ctx.fill();
        /* instrument cluster behind the wheel */
        rr(ctx, w * 0.185, h * 0.265, w * 0.205, h * 0.115, h * 0.025);
        ctx.fillStyle = '#0a0d11'; ctx.fill();
        ctx.strokeStyle = 'rgba(150,210,235,0.8)'; ctx.lineWidth = Math.max(1.2, h * 0.004);
        ctx.beginPath(); ctx.arc(w * 0.245, h * 0.325, h * 0.036, Math.PI * 0.75, Math.PI * 2.05); ctx.stroke();
        ctx.beginPath(); ctx.arc(w * 0.325, h * 0.325, h * 0.036, Math.PI * 0.9, Math.PI * 2.2); ctx.stroke();
        ctx.fillStyle = 'rgba(255,120,90,0.9)';
        ctx.beginPath(); ctx.moveTo(w * 0.245, h * 0.325); ctx.lineTo(w * 0.262, h * 0.3); ctx.stroke();
        ctx.fillStyle = 'rgba(200,230,245,0.85)';
        ctx.fillRect(w * 0.272, h * 0.308, w * 0.02, h * 0.012);
        ctx.fillRect(w * 0.215, h * 0.352, w * 0.05, h * 0.008);
        ctx.fillRect(w * 0.3, h * 0.352, w * 0.05, h * 0.008);
        /* centre screen, slightly angled */
        ctx.save(); ctx.translate(w * 0.565, h * 0.335); ctx.rotate(-0.035);
        drawScreen(ctx, -w * 0.1, -h * 0.085, w * 0.2, h * 0.17, night);
        ctx.restore();
        /* vents: driver, centre pair, passenger */
        drawVent(ctx, w * 0.045, h * 0.3, w * 0.075, h * 0.065);
        drawVent(ctx, w * 0.495, h * 0.44, w * 0.062, h * 0.05);
        drawVent(ctx, w * 0.572, h * 0.452, w * 0.062, h * 0.05);
        drawVent(ctx, w * 0.885, h * 0.34, w * 0.072, h * 0.06);
        /* glovebox panel, passenger side */
        ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.lineWidth = 1.4;
        ctx.fillStyle = 'rgba(255,255,255,0.04)';
        rr(ctx, w * 0.7, h * 0.43, w * 0.24, h * 0.11, h * 0.012); ctx.fill(); ctx.stroke();

        /* steering column + oblique wheel, left-centre */
        fillPoly(ctx, [[w * 0.3, h * 0.36], [w * 0.39, h * 0.375], [w * 0.385, h * 0.46], [w * 0.305, h * 0.44]], '#12151a');
        drawWheel(ctx, w * 0.295, h * 0.425, h * 0.205, accent, 0.72);

        /* centre console diagonal with selector + rotary controller */
        fillPoly(ctx, [[w * 0.435, h * 0.52], [w * 0.66, h * 0.5], [w * 0.785, h * 1.0], [w * 0.52, h * 1.0]],
            lg(ctx, 0, h * 0.5, 0, h, [[0, pal.seatDark], [1, '#0f0d0c']]));
        fillPoly(ctx, [[w * 0.475, h * 0.53], [w * 0.63, h * 0.515], [w * 0.735, h * 1.0], [w * 0.565, h * 1.0]],
            lg(ctx, 0, h * 0.515, 0, h, [[0, pal.seatMid], [1, pal.seatDark]]));
        ctx.strokeStyle = pal.trim; ctx.globalAlpha = 0.8; ctx.lineWidth = Math.max(1.3, h * 0.004);
        ctx.beginPath(); ctx.moveTo(w * 0.485, h * 0.535); ctx.lineTo(w * 0.575, h * 0.98); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(w * 0.62, h * 0.525); ctx.lineTo(w * 0.72, h * 0.98); ctx.stroke();
        ctx.globalAlpha = 1;
        drawShifter(ctx, w * 0.578, h * 0.625, h * 0.1, pal);
        ctx.save(); ctx.translate(w * 0.615, h * 0.745); ctx.scale(1, 1.25);
        ctx.fillStyle = lg(ctx, 0, -h * 0.05, 0, h * 0.05, [[0, '#2c3e52'], [1, '#11181f']]);
        ctx.beginPath(); ctx.arc(0, 0, h * 0.042, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = accent; ctx.globalAlpha = 0.75; ctx.lineWidth = Math.max(1.4, h * 0.005);
        ctx.beginPath(); ctx.arc(0, 0, h * 0.042, 0, Math.PI * 2); ctx.stroke();
        ctx.globalAlpha = 1; ctx.fillStyle = '#9fb6c6';
        ctx.beginPath(); ctx.arc(0, 0, h * 0.013, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
        ctx.fillStyle = 'rgba(255,255,255,0.35)';
        [0.585, 0.607, 0.629].forEach(function (fx) {
            ctx.beginPath(); ctx.arc(w * fx, h * 0.665, h * 0.006, 0, Math.PI * 2); ctx.fill();
        });

        /* floor shadows either side of the console */
        fillPoly(ctx, [[w * 0.12, h * 0.66], [w * 0.44, h * 0.6], [w * 0.52, h * 1.0], [w * 0.14, h * 1.0]], 'rgba(0,0,0,0.55)');
        fillPoly(ctx, [[w * 0.66, h * 0.58], [w * 0.94, h * 0.62], [w * 0.97, h * 1.0], [w * 0.72, h * 1.0]], 'rgba(0,0,0,0.5)');

        /* driver seat foreground (bottom-left) + passenger seat (bottom-right) */
        drawSeatBack(ctx, w * 0.055, h * 1.05, w * 0.34, h * 0.44, pal, { rear: false });
        drawCushion(ctx, w * 0.2, h * 1.0, w * 0.35, h * 0.1, pal, -w * 0.015);
        drawCushion(ctx, w * 0.825, h * 0.97, w * 0.37, h * 0.115, pal, w * 0.015);
        drawSeatBack(ctx, w * 1.02, h * 1.04, w * 0.3, h * 0.42, pal, { rear: false });
        sheen(ctx, w * 0.3, h * 0.18, w * 0.5, h * 0.5, 0.05);
        vignette(ctx, w, h, 0.4);
    }

    function paintInterior(canvas, vehicle, side, tod) {
        var ctx = canvas.getContext('2d');
        var w = canvas.width, h = canvas.height;
        if (!ctx || !w || !h) return;
        ctx.save();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, w, h);
        var night = tod === 'night';
        var pal = interiorPalette(vehicle);
        var accent = (vehicle && (vehicle.accentTrimHex || vehicle.factoryColorHex)) || '#00C8F0';
        var rhd = isRHD(vehicle);
        if (rhd) { ctx.translate(w, 0); ctx.scale(-1, 1); }
        if (side === 'passenger') paintPassengerSide(ctx, w, h, vehicle, pal, night, accent);
        else paintCabinDiagonal(ctx, w, h, vehicle, pal, night, accent);
        /* fine photographic grain breaks up the flat fills */
        var seed = 7, gi, gx, gy;
        for (gi = 0; gi < 2200; gi++) {
            seed = (seed * 16807) % 2147483647;
            gx = (seed % 10000) / 10000 * w;
            seed = (seed * 16807) % 2147483647;
            gy = (seed % 10000) / 10000 * h;
            ctx.fillStyle = gi % 2 ? 'rgba(255,255,255,0.028)' : 'rgba(0,0,0,0.03)';
            ctx.fillRect(gx, gy, 1.4, 1.4);
        }
        ctx.restore();
    }

    function paintDetailScene(canvas, vehicle, detail, tod) {
        var ctx = canvas.getContext('2d');
        var w = canvas.width, h = canvas.height;
        if (!ctx || !w || !h) return;
        ctx.save();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, w, h);
        var night = tod === 'night';
        var pal = interiorPalette(vehicle);
        var accent = (vehicle && (vehicle.accentTrimHex || vehicle.factoryColorHex)) || '#00C8F0';
        if (detail === 'engine') paintEngineBay(ctx, w, h, vehicle, pal, night, accent);
        else paintBootSpace(ctx, w, h, vehicle, pal, night, accent);
        var seed = 11, gi, gx, gy;
        for (gi = 0; gi < 1600; gi++) {
            seed = (seed * 16807) % 2147483647;
            gx = (seed % 10000) / 10000 * w;
            seed = (seed * 16807) % 2147483647;
            gy = (seed % 10000) / 10000 * h;
            ctx.fillStyle = gi % 2 ? 'rgba(255,255,255,0.028)' : 'rgba(0,0,0,0.03)';
            ctx.fillRect(gx, gy, 1.4, 1.4);
        }
        ctx.restore();
    }
    function paintCabinScene(canvas, vehicle, pov, tod) {
        if (pov && pov.detail) paintDetailScene(canvas, vehicle, pov.detail, tod);
        else paintInterior(canvas, vehicle, pov ? pov.side : 'cockpit', tod);
    }

    /* ------------------------------ tour -------------------------------- */
    function CarAngleTour(container, vehicle, options) {
        options = options || {};
        this.container = container;
        this.vehicle = vehicle;
        this.povIndex = 0;
        this.globalCondition = options.condition || 'auto';
        this.globalTime = options.timeOfDay || 'auto';
        this.stage = null;
        this._wantPlay = true;
        this._progressTimer = null;
        this._ro = null;
        this._build();
    }

    CarAngleTour.prototype._povPhoto = function (pov) {
        var v = this.vehicle;
        var media = mediaFor(v);
        var povs = media.povs || {};
        var slot = { 'engine': 'engineBay', 'boot': 'bootSpace', 'int-passenger': 'interiorPassenger', 'int-cabin': 'interiorCabin', 'ext-front': 'extFront', 'ext-rear': 'extRear', 'ext-side': 'extSide' }[pov.id];
        var entry = povs[slot];
        if (entry) {
            if (typeof entry === 'string') return { src: entry, credit: media.credit, license: media.license };
            if (entry.src) return { src: entry.src, credit: entry.credit, license: entry.license };
        }
        if (pov.kind === 'exterior') {
            var angles = media.angles || {};
            if (angles[pov.angle]) return { src: angles[pov.angle], credit: media.credit, license: media.license };
            if (pov.id === 'ext-front' && media.heroImage) return { src: media.heroImage, credit: media.credit, license: media.license };
        }
        return null;
    };

    CarAngleTour.prototype._build = function () {
        var v = this.vehicle;
        var conditions = (v && v.scenes && v.scenes.length) ? v.scenes.slice() : ['city', 'suburban', 'countryside', 'highway', 'coastal'];
        this.conditions = conditions;
        var condOptions = ['auto'].concat(conditions.filter(function (c) { return CONDITIONS.indexOf(c) !== -1; }));
        CONDITIONS.forEach(function (c) { if (condOptions.indexOf(c) === -1) condOptions.push(c); });

        var povBtns = POVS.map(function (p, i) {
            return '<button type="button" class="angle-btn' + (i === INITIAL_POV_INDEX ? ' is-active' : '') + '" data-tour-pov="' + p.id + '" data-tour-angle="' + p.id + '" aria-pressed="' + (i === INITIAL_POV_INDEX) + '">' + p.label + '</button>';
        }).join('');
        var condOpts = condOptions.map(function (c) {
            return '<option value="' + c + '"' + (c === this.globalCondition ? ' selected' : '') + '>' +
                (c === 'auto' ? 'Auto sequence' : prettyCond(c)) + '</option>';
        }, this).join('');
        var callouts = [
            v ? (v.make + ' ' + v.model) : '',
            v && v.yearLabel ? v.yearLabel : '',
            v && v.powertrain ? v.powertrain : '',
            v && v.drivetrain ? v.drivetrain : '',
            v && v.factoryColorHex ? 'Factory paint ' + v.factoryColorHex : ''
        ].filter(Boolean).map(function (c) { return '<span class="angle-callout">' + esc(c) + '</span>'; }).join('');

        this.container.innerHTML =
            '<div class="angle-tour">' +
              '<div class="angle-tour-stage" data-angle="front">' +
                '<canvas data-tour-canvas aria-label="Vehicle inspection scene"></canvas>' +
                '<div class="angle-tour-photo" data-tour-photo hidden><img data-tour-photo-img alt=""></div>' +
                '<span class="angle-tour-label" data-tour-label>Front</span>' +
                '<span class="angle-tour-credit" data-tour-credit hidden></span>' +
              '</div>' +
              '<div class="angle-tour-progress" data-tour-progress aria-hidden="true"></div>' +
              '<div class="angle-tour-controls">' +
                '<div class="angle-tour-angles" role="group" aria-label="Inspection point of view">' + povBtns + '</div>' +
                '<div class="angle-tour-row">' +
                  '<select data-tour-condition aria-label="Terrain condition">' + condOpts + '</select>' +
                  '<button type="button" class="angle-util" data-tour-time>Night</button>' +
                  '<button type="button" class="angle-util is-active" data-tour-play aria-pressed="true">Pause</button>' +
                '</div>' +
              '</div>' +
              '<div class="angle-tour-callouts">' + callouts + '</div>' +
            '</div>';

        this._canvas = this.container.querySelector('[data-tour-canvas]');
        this._photoWrap = this.container.querySelector('[data-tour-photo]');
        this._photoImg = this.container.querySelector('[data-tour-photo-img]');
        this._stageEl = this.container.querySelector('.angle-tour-stage');
        this._labelEl = this.container.querySelector('[data-tour-label]');
        this._creditEl = this.container.querySelector('[data-tour-credit]');
        this._progressEl = this.container.querySelector('[data-tour-progress]');

        var self = this;
        if (window.CarSceneStage && this._canvas && v) {
            this.stage = new window.CarSceneStage(this._canvas, {
                vehicle: v,
                conditions: conditions,
                timeOfDay: this.globalTime === 'night' ? 'night' : 'day',
                autoPlay: true,
                mediaGet: function (veh) { return mediaFor(veh); }
            });
            if (window.SceneBudget && window.SceneBudget.prioritize) window.SceneBudget.prioritize(this.stage);
        } else {
            this.container.querySelector('.angle-tour').innerHTML =
                '<div class="angle-tour-empty">Scene unavailable for this vehicle.</div>';
            return;
        }

        /* keep a canvas interior repainted after container resizes */
        if (window.ResizeObserver && this._stageEl) {
            this._ro = new window.ResizeObserver(function () {
                requestAnimationFrame(function () { self._repaintInteriorIfNeeded(); });
            });
            this._ro.observe(this._stageEl);
        }

        this._bindControls();
        this._paintTimeBtn();
        this._startProgressMirror();
        this.setPov(POVS[INITIAL_POV_INDEX].id);
    };

    CarAngleTour.prototype._currentPov = function () { return POVS[this.povIndex]; };

    CarAngleTour.prototype._repaintInteriorIfNeeded = function () {
        var pov = this._currentPov();
        if (pov && (pov.kind === 'interior' || pov.kind === 'detail') && !this._povPhoto(pov) && this._canvas) {
            paintCabinScene(this._canvas, this.vehicle, pov, this.stage ? this.stage.timeOfDay : 'day');
        }
    };

    CarAngleTour.prototype.setPov = function (povId) {
        var idx = POVS.findIndex(function (p) { return p.id === povId; });
        if (idx === -1) { idx = LEGACY_TO_POV[povId] ? POVS.findIndex(function (p) { return p.id === LEGACY_TO_POV[povId]; }) : -1; }
        if (idx === -1) return;
        this.povIndex = idx;
        var pov = POVS[idx];
        if (this._stageEl) this._stageEl.setAttribute('data-angle', pov.angle);
        if (this._labelEl) this._labelEl.textContent = pov.label + (this.vehicle ? ' / ' + this.vehicle.make + ' ' + this.vehicle.model : '');
        this.container.querySelectorAll('[data-tour-pov]').forEach(function (btn, i) {
            var on = i === idx;
            btn.classList.toggle('is-active', on);
            btn.setAttribute('aria-pressed', on ? 'true' : 'false');
        });

        var photo = this._povPhoto(pov);
        var canvas = this._canvas;
        if (photo) {
            this._photoImg.src = photo.src;
            this._photoImg.alt = (this.vehicle ? this.vehicle.make + ' ' + this.vehicle.model + ' — ' : '') + pov.label;
            this._photoWrap.hidden = false;
            if (canvas) canvas.style.visibility = 'hidden';
            if (this.stage && this.stage.pause) this.stage.pause();
            if (this._creditEl) {
                var creditTxt = photo.credit ? photo.credit + (photo.license ? ' · ' + photo.license : '') : '';
                this._creditEl.hidden = !creditTxt;
                this._creditEl.textContent = creditTxt;
            }
        } else if (pov.kind === 'interior' || pov.kind === 'detail') {
            this._photoWrap.hidden = true;
            if (canvas) {
                canvas.style.visibility = 'visible';
                canvas.setAttribute('aria-label', pov.label + ' view');
                paintCabinScene(canvas, this.vehicle, pov, this.stage ? this.stage.timeOfDay : 'day');
            }
            if (this.stage && this.stage.pause) this.stage.pause();
            if (this._creditEl) this._creditEl.hidden = true;
        } else {
            this._photoWrap.hidden = true;
            if (canvas) canvas.style.visibility = 'visible';
            if (this.stage && this._wantPlay && this.stage.play) this.stage.play();
            if (this._creditEl) this._creditEl.hidden = true;
        }
        this._paintPlayBtn();
    };

    CarAngleTour.prototype.stepPov = function (dir) {
        var next = (this.povIndex + dir + POVS.length) % POVS.length;
        this.setPov(POVS[next].id);
    };
    /* legacy angle API */
    CarAngleTour.prototype.setAngle = function (angleId) { this.setPov(angleId); };
    CarAngleTour.prototype.stepAngle = function (dir) { this.stepPov(dir); };

    CarAngleTour.prototype._bindControls = function () {
        var self = this;
        var c = this.container;
        c.querySelectorAll('[data-tour-pov]').forEach(function (btn) {
            btn.addEventListener('click', function () { self.setPov(btn.getAttribute('data-tour-pov')); });
        });
        var condSel = c.querySelector('[data-tour-condition]');
        if (condSel) condSel.addEventListener('change', function () { self.setCondition(condSel.value); });
        var timeBtn = c.querySelector('[data-tour-time]');
        if (timeBtn) timeBtn.addEventListener('click', function () { self.toggleTime(); });
        var playBtn = c.querySelector('[data-tour-play]');
        if (playBtn) playBtn.addEventListener('click', function () { self.togglePlay(); });
        c.addEventListener('keydown', function (ev) {
            if (ev.key === 'ArrowRight') { ev.preventDefault(); self.stepPov(1); }
            else if (ev.key === 'ArrowLeft') { ev.preventDefault(); self.stepPov(-1); }
        });
    };

    CarAngleTour.prototype._paintTimeBtn = function () {
        var btn = this.container.querySelector('[data-tour-time]');
        if (!btn || !this.stage) return;
        btn.textContent = this.stage.timeOfDay === 'day' ? 'Night' : 'Day';
    };
    CarAngleTour.prototype._paintPlayBtn = function () {
        var btn = this.container.querySelector('[data-tour-play]');
        if (!btn) return;
        btn.textContent = this._wantPlay ? 'Pause' : 'Play';
        btn.classList.toggle('is-active', this._wantPlay);
        btn.setAttribute('aria-pressed', this._wantPlay ? 'true' : 'false');
    };
    CarAngleTour.prototype._startProgressMirror = function () {
        var self = this;
        this._progressTimer = setInterval(function () {
            if (!self.stage || !self._progressEl) return;
            var prog = self._progressEl.style.getPropertyValue('--scene-progress');
            if (!prog && self.stage._stepStart != null) {
                var now = performance.now();
                var elapsed = self.stage._crossfading ? ((now - self.stage._fadeStart) / (self.stage._fadeMs || 1000)) :
                    Math.min(1, (now - self.stage._stepStart) / (self.stage._stepMs || 4500));
                self._progressEl.style.setProperty('--scene-progress', (Math.max(0, Math.min(1, elapsed)) * 100).toFixed(1) + '%');
            }
        }, 120);
    };

    CarAngleTour.prototype.setCondition = function (cond) {
        this.globalCondition = cond;
        if (!this.stage) return;
        if (cond === 'auto') {
            this.stage.conditions = (this.vehicle && this.vehicle.scenes) ? this.vehicle.scenes.slice() : this.conditions.slice();
        } else {
            this.stage.conditions = condOptionsFor(this.vehicle, cond);
        }
        this.stage.stepIndex = 0;
        this.stage._restartStep && this.stage._restartStep();
        this._repaintInteriorIfNeeded();
    };
    CarAngleTour.prototype.setTimeOfDay = function (tod) {
        this.globalTime = tod;
        if (this.stage) this.stage.setTimeOfDay(tod);
        this._paintTimeBtn();
        this._repaintInteriorIfNeeded();
    };
    CarAngleTour.prototype.toggleTime = function () {
        if (this.stage) this.stage.toggleTime();
        this._paintTimeBtn();
        this._repaintInteriorIfNeeded();
    };
    CarAngleTour.prototype.setPlaying = function (playing) {
        this._wantPlay = !!playing;
        var pov = this._currentPov();
        if (this.stage && pov && pov.kind === 'exterior' && !this._povPhoto(pov)) {
            if (playing) this.stage.play(); else this.stage.pause();
        }
        this._paintPlayBtn();
    };
    CarAngleTour.prototype.togglePlay = function () {
        this.setPlaying(!this._wantPlay);
    };
    CarAngleTour.prototype.destroy = function () {
        if (this._progressTimer) clearInterval(this._progressTimer);
        if (this._ro) { try { this._ro.disconnect(); } catch (e) {} }
        if (this.stage) {
            if (this.stage.pause) this.stage.pause();
            if (this.stage.deactivate) this.stage.deactivate();
            if (this.stage._ro) { try { this.stage._ro.disconnect(); } catch (e) {} }
            if (this.stage._stopLoop) this.stage._stopLoop();
        }
        this.container.innerHTML = '';
    };

    function condOptionsFor(vehicle, cond) {
        var list = (vehicle && vehicle.scenes) ? vehicle.scenes.slice() : ['city'];
        if (list.indexOf(cond) === -1) list.unshift(cond);
        return list;
    }

    function create(container, vehicle, options) {
        return new CarAngleTour(container, vehicle, options);
    }

    window.CarAngleTour = { create: create, ANGLES: ANGLES, POVS: POVS, CONDITIONS: CONDITIONS };
    window.createAngleTour = create;
})();
