'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..');
const sandbox = { window: {}, console };
sandbox.window = sandbox;
vm.createContext(sandbox);
for (const f of ['germany', 'usa', 'japan', 'china', 'europe', 'south-korea', 'india', 'australia', 'africa', 'south-america', 'eurasia', 'middle-east-sea']) {
  vm.runInContext(fs.readFileSync(path.join(ROOT, `src/data/cars/${f}.js`), 'utf8'), sandbox);
}
vm.runInContext(fs.readFileSync(path.join(ROOT, 'src/data/cars/index.js'), 'utf8'), sandbox);
vm.runInContext(fs.readFileSync(path.join(ROOT, 'js/data.js'), 'utf8'), sandbox);
vm.runInContext(fs.readFileSync(path.join(ROOT, 'src/lib/fitment.js'), 'utf8'), sandbox);

const F = sandbox.window.NyumbaFleet;
const D = sandbox.window.NyumbaData;
const FIT = sandbox.window.NyumbaFitment;

test('fleet has 326 unique vehicles', () => {
  assert.equal(F.vehicles.length, 326);
  assert.equal(new Set(F.vehicles.map((v) => v.slug)).size, 326);
  assert.equal(new Set(F.vehicles.map((v) => v.id)).size, 326);
});

test('every region has a flagship', () => {
  assert.equal(F.regions.length, 12);
  for (const r of F.regions) assert.ok(F.flagshipOf(r.slug), r.slug);
});

test('catalogue ids are unique', () => {
  assert.ok(D.parts.length >= 22);
  assert.equal(new Set(D.parts.map((p) => p.id)).size, D.parts.length);
  assert.equal(new Set(D.additionals.map((a) => a.id)).size, D.additionals.length);
  assert.ok(D.additionals.length > 500);
});

test('fitment matches bidirectionally', () => {
  const v = F.vehicles[0];
  assert.ok(FIT.matchParts(v, 3).length > 0);
  assert.ok(FIT.matchAdditionals(v, 3).length > 0);
  assert.ok(FIT.vehiclesForPart(D.parts[0]).length > 0);
});
