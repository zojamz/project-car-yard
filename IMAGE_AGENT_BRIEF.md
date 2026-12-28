# Image Agent Brief — 8-Photo Sets for 326 Vehicles

Project: Project Car Yard / Nyumba Motors (Kenya used-car marketplace)
Repo root: `C:\Users\Amina\Desktop\project car yard`
Task: generate an 8-angle photo set for every fleet vehicle, update the media
manifest, and keep the site build green.

This brief is self-contained. Do not rely on the prior conversation.

---

## 0. Read this first

- The fleet is **326 vehicles across 12 regions**. `tools/verify-fleet.js`
  asserts exactly 326 and per-region counts. The last build also reports
  **49 parts, 1014 additionals, 18 inventory listings**.
- A separate set of figures — **343 vehicles / 22 parts / 5817 fitment
  matches** — is not what the build reports. **Do not change data counts to
  match them.** Reconcile with the owner before any data edit. Use 326 as the
  media scope unless the owner explicitly changes it.
- Media source of truth: `data/media-manifest.json`.
- Generated registry: `src/lib/media-manifest.js` — **do not hand-edit**;
  regenerate through the project's existing fetcher/registry path.
- Existing photos: all 326 entries have a `heroImage`; only 12 have `angles`.
  `data/media-manifest.json` currently has **0 `povs` entries**, while
  `src/lib/media-manifest.js` contains some `povs` (e.g. Porsche). This is a
  stale/inconsistent state. Back up both before bulk work, and check that any
  regeneration preserves `povs` before overwriting them.
- Environment: Windows PowerShell. `python3` is broken — use `python`
  (3.11.9). Use `npm.cmd`, not `npm`. `curl` is an alias for
  `Invoke-WebRequest`; use `-Headers`/`-Body`, not `-H`/`-D`. There is no
  `head`/`grep`; use `Select-Object`/`Select-String`.
- Build: `npm.cmd run build`. It runs fleet/media/integrations checks,
  `node --test`, syntax checks, and the design audit.
- Test side effect: the verify probe appends inquiry `REQ-1015` to
  `data/db.json`. Back up `data/db.json` before running build/tests and restore
  it afterward (e.g. copy/restore, or `git checkout -- data/db.json` if git
  works in the session).
- Never write `MEDIA_CONTACT_EMAIL`, API keys, or other secrets into manifests,
  logs, prompts, or tracked files. Use placeholders.
- License/attribution rule: any real photo must keep its license, credit, and
  source. Do not claim a Creative Commons license for generated images unless
  it is actually true. Generated images are project-owned illustrative art.

---

## 1. Objective and scope

Produce **8 photographs per vehicle** for all **326** vehicles:

1. `01-hero` — front three-quarter (hero/thumbnail)
2. `02-front` — straight-on front
3. `03-left_side` — straight-on left side
4. `04-right_side` — straight-on right side
5. `05-rear` — straight-on rear
6. `06-dashboard` — driver + co-driver interior, steering wheel and dashboard
7. `07-trunk` — open boot/cargo bay
8. `08-engine` — open bonnet/engine bay

Total: **2,608 images** if every vehicle is complete. Treat this as a
checkpointed, phased job — not a single unbounded loop.

Default delivery path: `media/cars/<slug>/` using the numbered filenames above.
If replacing existing licensed assets, back up the manifests first and keep the
old license/credit/source records. If the owner has not approved replacement,
generate into `media/cars/<slug>/illustrative/` and do not point the live UI at
them without approval.

The existing 7-POV viewer (`js/car-angle-tour.js`) uses POV keys
`engineBay`, `bootSpace`, `interiorPassenger`, `interiorCabin`, `extFront`,
`extRear`, `extSide`, with `hero.jpg` as the Front fallback. Do not break it.
The new left/right/dashboard/trunk set can live in `angles` and, if needed, be
wired into the gallery/tour later. `verify-media.js` validates `povs` entries
(license/credit/source/matchedTitle, no duplicate Commons file per vehicle);
it does **not** currently validate `angles`, so self-check those.

---

## 2. Per-vehicle spec sheet

Pull the vehicle from `src/data/cars/*.js` + `index.js` (loaded through
`js/data.js` / `NyumbaFleet`). Required fields:

- `slug`, `make`, `model`, `year` / `yearLabel`
- `factoryColorHex` (authoritative paint)
- `mediaBasePath` (`media/cars/<slug>/`)
- `specs` (engine/power/transmission) for context only

Rules for missing data:

- **Trim/version:** use the most specific trim/version in the record. If the
  record only has the model, use the base/standard trim and record
  `trim assumed: base` in the queue. Do not invent a sporty/luxury trim.
- **Colour:** use `factoryColorHex`. Map it to a common name if one is known;
  otherwise include the hex in the prompt (e.g. "paint #1F8A5B"). Never change
  paint between the 8 views.
- **Wheels/interior:** not reliably present in the data. Derive them from the
  reference/base image. If there is no reference, use the model's standard
  wheels and a neutral cloth interior, and record `wheels/interior assumed`.
  Do not mix wheel designs or interiors across views.
- **Reference image:** generate or obtain `01-hero` first (or use an existing
  matching hero) and use it as the reference for `02`–`08`. If the generator
  supports reference-to-image/image-to-image, use it. If it supports seeds,
  reuse the seed and an identical prompt. If it supports none of these, the
  "same physical car" requirement cannot be guaranteed — stop and report rather
  than claiming 8 views of one car.
- Existing heroes may be used as references when the model/generation and colour
  match. Do not use a sibling variant (cabrio/speedster/cross hatch), wrong
  generation, or a generic/livery photo as the reference.

---

## 3. Hard constraints

### Same vehicle

- Same make, model, year, trim/version, colour, wheels, wheelsize/fitment,
  interior, badges, and body style across all 8 views.
- No changing wheels, colour, roof rails, spoilers, or interior between images.
- No stock photo of a different car in any slot.
- No CGI/illustration-looking cars if the brief calls for real automotive
  photography; generated images must read as realistic photographs.

### Style (all 8)

- Real-world automotive photography, high resolution, sharp focus, natural or
  studio lighting.
- Clean neutral background: light grey or seamless white. No other objects, no
  people, no other cars, no text/watermarks/logos competing for attention.
- No readable number plates. If a plate is unavoidable, blur/blank it.
- Consistent camera height and framing; even padding around the car (roughly
  8–10% margin). Lens/height should suit the body: ~1.2–1.5 m for sedans,
  adjusted for SUVs/vans; ~35–50 mm equivalent; 20–30° for the front 3/4.
- Consistent lighting across the set (soft key + fill, no harsh shadows).
- Right-hand drive interior (Kenyan market): steering wheel on the right,
  driver and co-driver side visible in `06-dashboard`.
- `07-trunk`: open boot/cargo bay; spare wheel/tools if applicable; no
  groceries/boxes/people.
- `08-engine`: open bonnet, clean engine bay, no tools/people.
- Fixed aspect **4:3** for every image (e.g. 1600×1200 master).

### Output format

- WebP, quality ~80–85; high-quality JPEG fallback only if WebP conversion is
  unavailable.
- Master 1600×1200; derivatives 960×720 and 480×360 where the UI needs
  responsive sizes. Do not cause layout shift: fixed aspect ratio and explicit
  width/height or `aspect-ratio` in consumption.
- Filenames exactly `01-hero.webp` … `08-engine.webp` (or `.jpg` fallback).
- Keep file sizes reasonable (target under ~1.5 MB per master; derivatives much
  smaller). Do not ship 12 MP masters to the browser.

### Disclosure

- Label every generated/illustrative image **"Illustrative image"** in the UI
  (badge/caption/alt), not baked into the photo.
- Apply the label to all generated/placeholder imagery. Real sourced photos use
  their credit/license line instead.
- Do not present generated art as the actual photo of a specific listed car when
  a real listing photo exists. If the generated set is used as listing imagery,
  keep the illustrative label visible.

---

## 4. Manifest and file contract

For each vehicle, update `data/media-manifest.json` entry `vehicles[slug]`:

```json
{
  "heroImage": "media/cars/<slug>/01-hero.webp",
  "thumbImage": "media/cars/<slug>/01-hero.webp",
  "angles": {
    "front": { "src": "media/cars/<slug>/02-front.webp", "license": "...", "credit": "...", "source": "...", "matchedTitle": "...", "matchScore": 0, "width": 1600, "height": 1200 },
    "left_side": { "...": "03-left_side.webp" },
    "right_side": { "...": "04-right_side.webp" },
    "rear": { "...": "05-rear.webp" },
    "dashboard": { "...": "06-dashboard.webp" },
    "trunk": { "...": "07-trunk.webp" },
    "engine": { "...": "08-engine.webp" }
  }
}
```

Field requirements per asset: `src` (local, under `media/cars/<slug>/`),
`license`, `credit`, `source`, `matchedTitle`, `matchScore`, `width`,
`height`. For generated assets, use an honest license string such as
`"Project-owned illustrative image"` and set `"generated": true`,
`"illustrative": true`. Do not put generated assets into `povs` if the POV
validator requires a Creative Commons/commercial license; keep them in
`angles` or resolve licensing explicitly before using `povs`.

If the existing 7-POV tour needs the new views, map them without breaking
current behavior:

- `extFront` ← `02-front`
- `extRear` ← `05-rear`
- `extSide` ← `03-left_side` or `04-right_side` (keep one side; add the other
  as a new slot only if the tour is extended)
- `interiorCabin` ← `06-dashboard`
- `bootSpace` ← `07-trunk`
- `engineBay` ← `08-engine`
- `heroImage`/`01-hero` ← front three-quarter

Do not delete existing licensed files unless replacement is approved. If
replacing, preserve the old license/credit/source records in a backup and
update the manifest atomically.

After writing the manifest, regenerate `src/lib/media-manifest.js` through the
project's existing path. **Verify the regeneration preserves `povs` and
`angles`** — the current data manifest has 0 `povs` while the generated JS has
some, so a naive regeneration can drop data. If regeneration is risky, stop and
report rather than hand-editing the generated file.

Optional queue file (recommended): `data/media-image-queue.json` with per
vehicle:

```json
{
  "slug": "<slug>",
  "status": "pending|in_progress|complete|partial|failed",
  "attempts": 0,
  "views": { "01-hero": "done", "...": "missing" },
  "reference": "media/cars/<slug>/01-hero.webp",
  "assumptions": ["trim assumed: base"],
  "error": null,
  "updatedAt": "ISO timestamp"
}
```

Make the job idempotent: skip complete vehicles, resume partial ones, cap
attempts (e.g. 3), and log rate-limit/backoff details without secrets.

---

## 5. Pipeline and operations

- Work in waves of ~5–10 vehicles, concurrency 1–2 for image APIs. Checkpoint
  every vehicle; never batch 326 in one unbounded loop.
- Priority: flagships/high-value vehicles first, then fleet order or region
  order. Report coverage (vehicles complete 8/8, partial, failed).
- Respect provider rate limits. Wikimedia Commons/Openverse have returned 429
  or `cirrussearch-too-busy-error`; back off and retry. Coverr has been rejected;
  Pixabay works for terrain. If a key is invalid/truncated, stop that provider
  and report — do not invent credentials or paste truncated secrets.
- If the image generator has quota/time limits, complete in waves and report
  exactly what is done. Do not silently replace missing images with placeholders
  and call them complete.
- Before bulk work: back up `data/media-manifest.json`,
  `src/lib/media-manifest.js`, and `data/db.json`.
- Run `npm.cmd run build` after each meaningful wave. It must stay green. If a
  check fails, fix the media/manifest or roll back; do not disable checks.

---

## 6. QA and acceptance

Per vehicle:

1. All 8 files exist at the expected paths, are valid WebP/JPEG, 4:3, and have
   sane dimensions/file sizes.
2. Manifest entries exist for every delivered view with required metadata.
3. No duplicate file reused across views; no wrong model/generation/colour.
4. `01` is a front 3/4; `02` straight front; `03` left; `04` right; `05` rear;
   `06` interior/dashboard; `07` boot; `08` engine.
5. Interior is RHD; no readable plates/text/logos; neutral background; consistent
   padding/lighting across the set.

Build/global:

- `npm.cmd run build` passes (fleet 326, media, integrations, tests, design).
- Fleet/parts/additionals/inventory counts unchanged (326/49/1014/18).
- Spot-check at least 10 vehicles (including flagships and at least 3 regions)
  via contact sheet or thumbnail grid for consistency and labelling.
- Report: total vehicles in scope, complete 8/8, partial, failed, images
  delivered, manifest/regeneration result, build result, assumptions, blockers.

Do not claim 2,608 images unless all are actually present and validated.

---

## 7. Stop and escalate

Stop and report (do not guess) when:

- The 326 vs 343 / 49 vs 22 / 1014 vs 5817 data discrepancy affects scope.
- Trim/colour/wheels/interior are unknown and the choice would change the car.
- A generator cannot guarantee the same physical car, or credentials are
  missing/invalid/truncated.
- Replacing existing licensed assets would violate attribution/share-alike
  obligations, or replacement was not approved.
- The build fails or a manifest regeneration drops `povs`/`angles`.
- The requested 2,608 images cannot be completed in the available quota/time —
  report partial coverage and a resume plan instead of faking it.

---

## 8. Final report format

```text
Scope: 326 vehicles / 2,608 expected views
Complete 8/8: N
Partial: N (list missing views)
Failed: N (list reason)
Images delivered: N
Manifest updated: yes/no; registry regenerated: yes/no
Build: pass/fail (command + result)
Spot checks: N vehicles, findings
Assumptions: trim/wheels/interior/colour-name notes
Blockers: credentials, rate limits, licensing, data counts
Next step: resume command/wave and what remains
```
