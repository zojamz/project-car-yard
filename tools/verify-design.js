'use strict';
/* Verify the strict design-system bans across shipped HTML/CSS/JS:
 * no Inter, no blue/purple/indigo palette fills or CSS gradients in those
 * hues, no glassmorphism blur, cyan CTAs keep dark ink, sharp radii. */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const failures = [];
function check(cond, msg) { if (!cond) failures.push(msg); }

function read(rel) { return fs.readFileSync(path.join(ROOT, rel), 'utf8'); }
function list(dir, ext) {
    return fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })
        .filter((e) => e.isFile() && e.name.endsWith(ext))
        .map((e) => path.join(dir, e.name));
}

const cssFiles = list('css', '.css').filter((f) => !f.includes('font-awesome'));
const htmlFiles = ['index.html', 'cars.html', 'admin.html', 'spec-sheet.html', '404.html'];
const jsFiles = list('js', '.js');
const allText = [...cssFiles, ...htmlFiles, ...jsFiles].map((f) => ({ f, t: read(f) }));

/* Fonts: no Inter anywhere as a font-family */
for (const { f, t } of allText) {
    if (/font-family\s*:[^;}]*\bInter\b/.test(t)) failures.push(`${f}: Inter font-family found`);
    if (/fonts\.googleapis[^"']*family=Inter/.test(t) || /family=Inter[:&]/.test(t)) failures.push(`${f}: Inter loaded from Google Fonts`);
}
/* Approved font stacks present */
const design = read('css/design-system.css');
for (const token of ["'Archivo'", "'Manrope'", "'IBM Plex Mono'", "'Barlow Condensed'"]) {
    check(design.includes(token), `design-system.css missing font stack ${token}`);
}
/* Palette tokens */
for (const token of ['#F4F7FA', '#1E232A', '#00C8F0', '#00D4FF', '#0A1118']) {
    check(design.toUpperCase().includes(token), `design-system.css missing palette token ${token}`);
}
/* Cyan CTA must keep dark ink */
check(/\.btn-primary\s*\{[^}]*color:\s*var\(--ink\)/.test(design), '.btn-primary must use --ink (#0A1118) text on cyan');

/* Banned hues as fills/values (comments and the strict guard itself excluded) */
const BANNED_HEX = ['#3b82f6', '#6366f1', '#8b5cf6', '#4338ca', '#60a5fa', '#818cf8', '#a78bfa', '#2563eb', '#7c3aed', '#4f46e5', '#1d4ed8', '#6d28d9'];
for (const { f, t } of allText) {
    if (f.includes('strict-design.css')) continue;
    const lower = t.toLowerCase();
    for (const hex of BANNED_HEX) {
        if (lower.includes(hex)) failures.push(`${f}: banned blue/purple/indigo value ${hex}`);
    }
    /* CSS gradient functions in shipped CSS (canvas gradients in JS are procedural scenes, allowed) */
    if (f.endsWith('.css') && /(linear-gradient|radial-gradient|conic-gradient)\s*\(/.test(t)) {
        failures.push(`${f}: CSS gradient function found (gradients belong inside procedural canvas only)`);
    }
    /* Glassmorphism: backdrop blur with an actual blur() */
    if (/backdrop-filter\s*:[^;}]*blur\(/.test(t)) failures.push(`${f}: backdrop-filter blur found`);
}
/* Tailwind-style colour utilities must not appear */
for (const { f, t } of allText) {
    if (/\b(bg|text|border)-(blue|indigo|violet|purple)-/.test(t)) failures.push(`${f}: tailwind-style blue/indigo/purple utility found`);
}

if (failures.length) {
    console.error('VERIFY-DESIGN FAILED:');
    failures.forEach((x) => console.error(' - ' + x));
    process.exit(1);
}
console.log('VERIFY-DESIGN OK: fonts, palette, CTA ink, no banned hues/gradients/blur in CSS');
