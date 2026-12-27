/* Project Car Yard — fitment engine.
 * Bidirectional matching between the 343-vehicle fleet and the spare-parts /
 * additionals catalogue. A vehicle lists compatiblePartTags + additionalTags;
 * every catalogue item lists fitmentTags. Matching is tag-based and is always
 * labelled as a catalog reference — final fitment is confirmed by VIN.
 */
(function () {
    'use strict';

    function catalogue() {
        var data = (typeof window !== 'undefined' && window.NyumbaData) || {};
        return {
            parts: Array.isArray(data.parts) ? data.parts : [],
            additionals: Array.isArray(data.additionals) ? data.additionals : []
        };
    }

    function fleet() {
        return (typeof window !== 'undefined' && window.NyumbaFleet) || { vehicles: [] };
    }

    function overlap(a, b) {
        if (!Array.isArray(a) || !Array.isArray(b)) return 0;
        var set = {};
        a.forEach(function (t) { set[t] = true; });
        var n = 0;
        b.forEach(function (t) { if (set[t]) n += 1; });
        return n;
    }

    function matchParts(vehicle, limit) {
        if (!vehicle) return [];
        var cat = catalogue();
        var scored = cat.parts.map(function (part) {
            var score = overlap(vehicle.compatiblePartTags, part.fitmentTags);
            if (part.make && vehicle.make && part.make.toLowerCase() === vehicle.make.toLowerCase()) score += 2;
            if (part.powertrain && part.powertrain === vehicle.powertrain) score += 1;
            return { part: part, score: score };
        }).filter(function (row) { return row.score > 0; });
        scored.sort(function (a, b) { return b.score - a.score || a.part.price - b.part.price; });
        return scored.slice(0, limit || 8).map(function (row) { return row.part; });
    }

    function matchAdditionals(vehicle, limit) {
        if (!vehicle) return [];
        var cat = catalogue();
        var scored = cat.additionals.map(function (item) {
            var score = overlap(vehicle.additionalTags, item.fitmentTags);
            if (item.vehicleSlug === vehicle.slug) score += 10;
            return { item: item, score: score };
        }).filter(function (row) { return row.score > 0; });
        scored.sort(function (a, b) { return b.score - a.score || a.item.price - b.item.price; });
        return scored.slice(0, limit || 6).map(function (row) { return row.item; });
    }

    function matchedCount(vehicle) {
        if (!vehicle) return 0;
        var cat = catalogue();
        var tags = vehicle.compatiblePartTags || [];
        return cat.parts.filter(function (part) {
            return overlap(tags, part.fitmentTags) > 0;
        }).length + cat.additionals.filter(function (item) {
            return overlap(vehicle.additionalTags, item.fitmentTags) > 0;
        }).length;
    }

    function vehiclesForPart(part) {
        if (!part) return [];
        var all = fleet().vehicles || [];
        return all.filter(function (vehicle) {
            return overlap(vehicle.compatiblePartTags, part.fitmentTags) > 0;
        });
    }

    function checkVin(vin) {
        var clean = String(vin || '').trim().toUpperCase();
        if (!/^[A-HJ-NPR-Z0-9]{17}$/.test(clean)) {
            return Promise.reject(new Error('Enter a valid 17-character VIN or chassis number.'));
        }
        return fetch('/api/fitment', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ vin: clean })
        }).then(function (resp) {
            if (!resp.ok) {
                return resp.json().catch(function () { return {}; }).then(function (body) {
                    throw new Error(body.error || 'Fitment lookup failed.');
                });
            }
            return resp.json();
        });
    }

    window.NyumbaFitment = {
        matchParts: matchParts,
        matchAdditionals: matchAdditionals,
        matchedCount: matchedCount,
        vehiclesForPart: vehiclesForPart,
        checkVin: checkVin
    };
})();
