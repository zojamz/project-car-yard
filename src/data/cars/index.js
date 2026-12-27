/* Project Car Yard — fleet index.
 * Expands the 12 regional modules (window.NyumbaRegionData) into the full
 * 326-vehicle roster with derived schema fields, and exposes window.NyumbaFleet.
 * Each regional module stores compact tuples:
 *   [make, model, yearLabel, year, vehicleClass, silhouette, powertrain,
 *    drivetrain, factoryColorHex, country, summary, engine, power,
 *    transmission, seats]
 */
(function () {
    'use strict';

    var CLASS_PLAYLISTS = {
        suv_offroad: ['offroad', 'countryside', 'desert_dunes', 'mountain_pass', 'suburban', 'city'],
        pickup: ['offroad', 'countryside', 'desert_dunes', 'mountain_pass', 'suburban', 'city'],
        lorry_truck: ['highway', 'industrial_yard', 'countryside', 'city', 'wet_rain'],
        bus_coach: ['city', 'suburban', 'highway', 'countryside'],
        supercar: ['city', 'mountain_pass', 'coastal', 'track', 'highway', 'wet_rain'],
        muscle: ['city', 'mountain_pass', 'coastal', 'track', 'highway', 'wet_rain'],
        ev: ['city', 'suburban', 'countryside', 'highway', 'coastal', 'wet_rain'],
        sedan: ['city', 'suburban', 'countryside', 'highway', 'coastal', 'wet_rain'],
        hatch: ['city', 'suburban', 'countryside', 'highway', 'coastal', 'wet_rain'],
        luxury: ['city', 'suburban', 'countryside', 'highway', 'coastal', 'wet_rain'],
        vintage: ['countryside', 'coastal', 'suburban', 'city', 'mountain_pass']
    };

    var CLASS_PART_TAGS = {
        suv_offroad: ['filters', 'brakes', 'suspension', 'engine', 'cooling', 'electrical', 'body', 'offroad'],
        pickup: ['filters', 'brakes', 'suspension', 'engine', 'cooling', 'electrical', 'body', 'offroad'],
        lorry_truck: ['heavy-brakes', 'heavy-engine', 'heavy-suspension', 'filters', 'electrical', 'commercial'],
        bus_coach: ['heavy-brakes', 'heavy-engine', 'heavy-suspension', 'filters', 'electrical', 'commercial'],
        supercar: ['brakes', 'suspension', 'engine', 'performance', 'aero', 'electrical'],
        muscle: ['brakes', 'suspension', 'engine', 'performance', 'electrical', 'body'],
        ev: ['ev-brakes', 'ev-thermal', 'ev-charging', 'filters', 'suspension', 'electrical', 'aero'],
        sedan: ['filters', 'brakes', 'suspension', 'engine', 'cooling', 'electrical', 'body'],
        hatch: ['filters', 'brakes', 'suspension', 'engine', 'cooling', 'electrical', 'body'],
        luxury: ['filters', 'brakes', 'suspension', 'engine', 'cooling', 'electrical', 'body', 'interior'],
        vintage: ['vintage-carb', 'vintage-ignition', 'vintage-trim', 'brakes', 'suspension', 'electrical', 'body']
    };

    var CLASS_ADDITIONAL_TAGS = {
        suv_offroad: ['offroad', 'recovery', 'cargo', 'lighting'],
        pickup: ['offroad', 'recovery', 'cargo', 'lighting'],
        lorry_truck: ['commercial', 'cargo', 'safety'],
        bus_coach: ['commercial', 'safety', 'comfort'],
        supercar: ['performance', 'aero', 'brakes', 'interior'],
        muscle: ['performance', 'aero', 'brakes', 'interior'],
        ev: ['charging', 'thermal', 'aero', 'storage'],
        sedan: ['comfort', 'cargo', 'lighting', 'interior'],
        hatch: ['comfort', 'cargo', 'lighting', 'interior'],
        luxury: ['comfort', 'cargo', 'lighting', 'interior'],
        vintage: ['period', 'electrical', 'interior']
    };

    var REGIONS = [
        { slug: 'germany', name: 'Germany', code: 'DE', countries: ['Germany'], flagship: 'porsche-911-gt3-rs-992' },
        { slug: 'usa', name: 'USA', code: 'US', countries: ['USA'], flagship: 'dodge-charger-r-t' },
        { slug: 'japan', name: 'Japan', code: 'JP', countries: ['Japan'], flagship: 'toyota-land-cruiser-79-series-double-cab' },
        { slug: 'china', name: 'China', code: 'CN', countries: ['China'], flagship: 'byd-yangwang-u8' },
        { slug: 'europe', name: 'Europe (Non-German)', code: 'EU', countries: ['United Kingdom', 'Italy', 'France', 'Sweden', 'Czechia', 'Spain', 'Romania', 'Croatia', 'Netherlands'], flagship: 'ferrari-296-gtb' },
        { slug: 'south-korea', name: 'South Korea', code: 'KR', countries: ['South Korea'], flagship: 'hyundai-ioniq-5' },
        { slug: 'india', name: 'India', code: 'IN', countries: ['India'], flagship: 'mahindra-thar' },
        { slug: 'australia', name: 'Australia', code: 'AU', countries: ['Australia'], flagship: 'ford-falcon-xy-gt-ho-phase-iii' },
        { slug: 'africa', name: 'Africa', code: 'AF', countries: ['Kenya', 'Nigeria', 'Ghana', 'Uganda', 'Tunisia', 'Morocco', 'South Africa'], flagship: 'paramount-marauder' },
        { slug: 'south-america', name: 'South & Latin America', code: 'SA', countries: ['Brazil', 'Argentina', 'Mexico'], flagship: 'volkswagen-kombi-last-edition' },
        { slug: 'eurasia', name: 'Eurasia', code: 'EA', countries: ['Russia', 'Ukraine', 'Belarus'], flagship: 'lada-niva-legend' },
        { slug: 'middle-east-sea', name: 'Middle East & SEA', code: 'ME', countries: ['Malaysia', 'Vietnam', 'Turkey', 'UAE', 'Iran', 'Indonesia'], flagship: 'w-motors-lykan-hypersport' }
    ];

    var ACCENT_TRIMS = ['#1E232A', '#00C8F0', '#C8102E', '#F4F7FA', '#C97A10', '#1F8A5B'];

    function slugify(str) {
        return String(str)
            .replace(/½/g, '-1-2')
            .normalize('NFD').replace(/[̀-ͯ]/g, '')
            .toLowerCase()
            .replace(/&/g, 'and')
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-+|-+$/g, '')
            .replace(/-{2,}/g, '-');
    }

    function hashCode(str) {
        var h = 0;
        for (var i = 0; i < str.length; i++) {
            h = ((h << 5) - h + str.charCodeAt(i)) | 0;
        }
        return Math.abs(h);
    }

    function eraOf(year) {
        if (year <= 1999) return '1950-1999';
        if (year <= 2014) return '2000-2014';
        return '2015-2026';
    }

    function partTagsFor(vehicleClass, powertrain, isVintage) {
        var tags = (CLASS_PART_TAGS[vehicleClass] || CLASS_PART_TAGS.sedan).slice();
        if (powertrain === 'EV' && tags.indexOf('ev-thermal') === -1) tags.push('ev-thermal', 'ev-charging', 'ev-brakes');
        if (powertrain === 'Hybrid' && tags.indexOf('engine') === -1) tags.push('engine');
        if (powertrain === 'Diesel Heavy' && tags.indexOf('heavy-engine') === -1) tags.push('heavy-engine', 'heavy-brakes', 'heavy-suspension');
        if (isVintage && tags.indexOf('vintage-carb') === -1) tags.push('vintage-carb', 'vintage-ignition', 'vintage-trim');
        return tags;
    }

    function expand(raw, region, seq) {
        var make = raw[0], model = raw[1], yearLabel = raw[2], year = raw[3],
            vehicleClass = raw[4], silhouette = raw[5], powertrain = raw[6],
            drivetrain = raw[7], color = raw[8], country = raw[9], summary = raw[10],
            engine = raw[11], power = raw[12], transmission = raw[13], seats = raw[14];
        var slug = slugify(make + ' ' + model);
        var isVintage = year <= 1999;
        var isElectric = powertrain === 'EV';
        var isCommercial = vehicleClass === 'lorry_truck' || vehicleClass === 'bus_coach' ||
            silhouette === 'lorry_cabover' || silhouette === 'lorry_heavy' || silhouette === 'bus_coach';
        var num = String(seq);
        while (num.length < 3) num = '0' + num;
        return {
            id: region.code + '-' + num,
            slug: slug,
            make: make,
            model: model,
            yearLabel: yearLabel,
            year: year,
            era: eraOf(year),
            region: region.slug,
            country: country,
            vehicleClass: vehicleClass,
            silhouette: silhouette,
            powertrain: powertrain,
            drivetrain: drivetrain,
            factoryColorHex: color,
            accentTrimHex: ACCENT_TRIMS[hashCode(slug) % ACCENT_TRIMS.length],
            isVintage: isVintage,
            isElectric: isElectric,
            isCommercial: isCommercial,
            scenes: (CLASS_PLAYLISTS[vehicleClass] || CLASS_PLAYLISTS.sedan).slice(),
            summary: summary,
            specs: { engine: engine, power: power, transmission: transmission, seats: seats },
            compatiblePartTags: partTagsFor(vehicleClass, powertrain, isVintage),
            additionalTags: (CLASS_ADDITIONAL_TAGS[vehicleClass] || CLASS_ADDITIONAL_TAGS.sedan).slice(),
            mediaBasePath: 'media/cars/' + slug + '/'
        };
    }

    var rawByRegion = (typeof window !== 'undefined' && window.NyumbaRegionData) || {};
    var vehicles = [];
    var bySlug = {};
    var byRegion = {};
    var regionBySlug = {};

    REGIONS.forEach(function (region) {
        regionBySlug[region.slug] = region;
        var list = rawByRegion[region.slug] || [];
        byRegion[region.slug] = [];
        list.forEach(function (raw, i) {
            var veh = expand(raw, region, i + 1);
            vehicles.push(veh);
            bySlug[veh.slug] = veh;
            byRegion[region.slug].push(veh);
        });
    });

    window.NyumbaFleet = {
        vehicles: vehicles,
        regions: REGIONS,
        bySlug: bySlug,
        byRegion: byRegion,
        regionBySlug: regionBySlug,
        count: vehicles.length,
        getBySlug: function (slug) { return bySlug[slug] || null; },
        getRegion: function (slug) { return regionBySlug[slug] || null; },
        flagshipOf: function (regionSlug) {
            var region = regionBySlug[regionSlug];
            if (!region) return null;
            return bySlug[region.flagship] || (byRegion[regionSlug] || [])[0] || null;
        }
    };
})();
