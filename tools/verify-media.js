'use strict';
/* Verify media integrity: every local src/href in the HTML shells resolves,
 * and every registered media slot carries license + credit + source. */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const failures = [];
function check(cond, msg) { if (!cond) failures.push(msg); }

/* 1. Local references in HTML shells */
for (const html of ['index.html', 'cars.html', 'admin.html', 'spec-sheet.html', '404.html']) {
    const file = path.join(ROOT, html);
    if (!fs.existsSync(file)) { failures.push(`missing ${html}`); continue; }
    const text = fs.readFileSync(file, 'utf8');
    const refs = [...text.matchAll(/(?:src|href)="([^"]+)"/g)].map((m) => m[1]);
    for (const ref of refs) {
        if (/^(https?:|#|mailto:|tel:|data:)/.test(ref) || ref === '') continue;
        const clean = ref.split('?')[0].split('#')[0].replace(/^\//, '');
        if (!clean) continue;
        const target = path.join(ROOT, clean);
        if (!fs.existsSync(target)) failures.push(`${html}: broken local ref "${ref}"`);
    }
    if (/\.jpg/i.test(text) && html === 'index.html') {
        /* brake diagrams are SVG; no raster photo refs should remain */
        const jpgs = [...text.matchAll(/(?:src|href)="([^"]+\.jpg)"/gi)].map((m) => m[1]);
        jpgs.forEach((j) => failures.push(`index.html: unexpected raster photo ref "${j}" (use procedural SVG)`));
    }
}

/* 2. Media manifest registry loads and slots are well-formed */
const sandbox = { window: {}, console };
sandbox.window = sandbox;
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(ROOT, 'src/lib/media-manifest.js'), 'utf8'), sandbox, { filename: 'media-manifest.js' });
const Media = sandbox.window.NyumbaMedia;
check(!!Media, 'NyumbaMedia registry missing');
if (Media) {
    const vehicles = Media.registry.vehicles || {};
    const COMMERCIAL = /(cc0|public domain|cc by\b|cc by-sa|cc-by|pdm|gfdl)/i;
    let povCount = 0;
    for (const [slug, entry] of Object.entries(vehicles)) {
        const hasAsset = entry.heroImage || entry.thumbImage || entry.model3dUrl ||
            Object.keys(entry.angles || {}).length || Object.keys(entry.videos || {}).length;
        if (hasAsset) {
            check(!!entry.license, `media ${slug}: asset without license`);
            check(!!entry.credit, `media ${slug}: asset without credit`);
            check(!!entry.source, `media ${slug}: asset without source`);
        }
        /* POV slots: real local file, commercial license, credit, source,
         * and never the same Commons file twice on one vehicle */
        const seenTitles = new Set(entry.matchedTitle ? [entry.matchedTitle] : []);
        for (const [slot, pov] of Object.entries(entry.povs || {})) {
            povCount++;
            check(pov && typeof pov === 'object', `media ${slug}.${slot}: pov entry is not an object`);
            if (!pov || typeof pov !== 'object') continue;
            check(typeof pov.src === 'string' && pov.src.startsWith(`media/cars/${slug}/`),
                `media ${slug}.${slot}: bad pov src "${pov.src}"`);
            if (typeof pov.src === 'string') {
                check(fs.existsSync(path.join(ROOT, pov.src)), `media ${slug}.${slot}: pov file missing (${pov.src})`);
            }
            check(COMMERCIAL.test(pov.license || ''), `media ${slug}.${slot}: non-commercial license "${pov.license}"`);
            check(!!pov.credit, `media ${slug}.${slot}: pov without credit`);
            check(!!pov.source, `media ${slug}.${slot}: pov without source`);
            check(!!pov.matchedTitle, `media ${slug}.${slot}: pov without matchedTitle`);
            if (pov.matchedTitle) {
                check(!seenTitles.has(pov.matchedTitle), `media ${slug}.${slot}: duplicate Commons file "${pov.matchedTitle}"`);
                seenTitles.add(pov.matchedTitle);
            }
        }
    }
    console.log(`VERIFY-MEDIA POV slots: ${povCount}`);
}

/* 3. Optional data/media-manifest.json, when present, must be valid */
const manifestPath = path.join(ROOT, 'data', 'media-manifest.json');
if (fs.existsSync(manifestPath)) {
    try {
        const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
        check(typeof manifest === 'object' && manifest !== null, 'data/media-manifest.json is not an object');
    } catch (e) {
        failures.push(`data/media-manifest.json invalid JSON: ${e.message}`);
    }
}

/* 4. Procedural diagram SVGs exist and are well-formed enough to render */
for (const svg of ['brake-assembly-new.svg', 'brake-disk-worn.svg', 'brake-calipers.svg', 'brake-pads.svg', 'shock-absorber-diagram.svg']) {
    const file = path.join(ROOT, 'images', svg);
    check(fs.existsSync(file), `missing diagram images/${svg}`);
    if (fs.existsSync(file)) {
        const text = fs.readFileSync(file, 'utf8');
        check(text.includes('<svg'), `images/${svg} does not look like SVG`);
    }
}

if (failures.length) {
    console.error('VERIFY-MEDIA FAILED:');
    failures.forEach((f) => console.error(' - ' + f));
    process.exit(1);
}
console.log('VERIFY-MEDIA OK: all local refs resolve, media slots licensed/credited, diagrams present');
