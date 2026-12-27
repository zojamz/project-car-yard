'use strict';
/* Verify the 326-vehicle fleet, catalogue, and fitment engine by loading
 * the browser data files in a VM (the same way server.js does). */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const REGION_FILES = ['germany', 'usa', 'japan', 'china', 'europe', 'south-korea', 'india', 'australia', 'africa', 'south-america', 'eurasia', 'middle-east-sea'];
const EXPECTED = { germany: 26, usa: 36, japan: 35, china: 26, europe: 45, 'south-korea': 25, india: 24, australia: 24, africa: 10, 'south-america': 25, eurasia: 25, 'middle-east-sea': 25 };

const sandbox = { window: {}, console };
sandbox.window = sandbox;
vm.createContext(sandbox);
const files = REGION_FILES.map((r) => `src/data/cars/${r}.js`).concat(['src/data/cars/index.js', 'js/data.js', 'src/lib/fitment.js', 'src/lib/media-manifest.js']);
for (const f of files) vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), sandbox, { filename: f });

const F = sandbox.window.NyumbaFleet;
const D = sandbox.window.NyumbaData;
const FIT = sandbox.window.NyumbaFitment;
const failures = [];
function check(cond, msg) { if (!cond) failures.push(msg); }

check(F && Array.isArray(F.vehicles), 'NyumbaFleet.vehicles missing');
const vehicles = F.vehicles || [];
check(vehicles.length === 326, `expected 326 vehicles, got ${vehicles.length}`);
check(new Set(vehicles.map((v) => v.slug)).size === vehicles.length, 'duplicate vehicle slugs');
check(new Set(vehicles.map((v) => v.id)).size === vehicles.length, 'duplicate vehicle ids');
for (const [slug, count] of Object.entries(EXPECTED)) {
    const got = (F.byRegion[slug] || []).length;
    check(got === count, `region ${slug}: expected ${count}, got ${got}`);
    check(!!F.flagshipOf(slug), `region ${slug}: flagship missing`);
}
const REQUIRED = ['id', 'slug', 'make', 'model', 'yearLabel', 'region', 'country', 'vehicleClass', 'silhouette', 'powertrain', 'factoryColorHex', 'summary'];
let bad = 0;
for (const v of vehicles) {
    for (const k of REQUIRED) if (v[k] == null || v[k] === '') bad++;
    if (!Array.isArray(v.scenes) || !v.scenes.length) bad++;
    if (!Array.isArray(v.compatiblePartTags) || !v.compatiblePartTags.length) bad++;
    if (!Array.isArray(v.additionalTags) || !v.additionalTags.length) bad++;
    if (!v.specs || !v.specs.engine || !v.specs.power || !v.specs.transmission) bad++;
    if (!/^#[0-9A-Fa-f]{6}$/.test(v.factoryColorHex || '')) bad++;
}
check(bad === 0, `${bad} vehicle field(s) invalid`);

check(D && Array.isArray(D.parts) && D.parts.length >= 22, `parts catalogue too small (${D && D.parts.length})`);
check(new Set((D.parts || []).map((p) => p.id)).size === (D.parts || []).length, 'duplicate part ids');
check(Array.isArray(D.additionals) && D.additionals.length > 500, `additionals too few (${D && D.additionals.length})`);
check(new Set((D.additionals || []).map((a) => a.id)).size === (D.additionals || []).length, 'duplicate additional ids');
check(Array.isArray(D.inventory) && D.inventory.length > 0, 'demo inventory empty');
for (const k of ['initialBuildList', 'initialPickQueue', 'initialPriorityJobs', 'initialArchivedInquiries']) {
    check(Array.isArray(D[k]), `NyumbaData.${k} missing`);
}
const sample = vehicles[0];
check(FIT && FIT.matchParts(sample, 3).length > 0, 'fitment.matchParts returned nothing for sample vehicle');
check(FIT && FIT.matchAdditionals(sample, 3).length > 0, 'fitment.matchAdditionals returned nothing for sample vehicle');
check(FIT && FIT.matchedCount(sample) > 0, 'fitment.matchedCount is zero for sample vehicle');
check(FIT && FIT.vehiclesForPart(D.parts[0]).length > 0, 'fitment.vehiclesForPart returned nothing');

if (failures.length) {
    console.error('VERIFY-FLEET FAILED:');
    failures.forEach((f) => console.error(' - ' + f));
    process.exit(1);
}
console.log(`VERIFY-FLEET OK: ${vehicles.length} vehicles, ${F.regions.length} regions, ${D.parts.length} parts, ${D.additionals.length} additionals, ${D.inventory.length} inventory`);
