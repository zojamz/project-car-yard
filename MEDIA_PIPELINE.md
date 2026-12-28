# Project Car Yard media pipeline

The storefront remains a vanilla HTML/JavaScript app. GSAP and ScrollTrigger are bundled locally; CSS and the existing Canvas scene are the fallback, so the pages still work with no media API key and no downloaded media. The manifests only receive an asset after its source, license, dimensions, and file have been checked. Unsplash results remain hotlinked to satisfy Unsplash's download rules.

## Install and verify

Use Node.js 20.9 or newer. The image optimizer is Sharp; video optimization uses `ffmpeg` when it is installed and otherwise preserves the original supported video format.
```powershell
npm install
npm run build
npm audit
```

## Car photographs

Preview the 12 regional flagships and all seven extra angle slots:

```powershell
npm run media:images -- --dry-run --flagships-only --limit=12
```

Fetch a small real batch when providers are available:

```powershell
npm run media:images -- --flagships-only --limit=12
```

Other selectors are `--region=germany`, `--slug=vehicle-slug`, `--offset=25`, `--limit=25`, `--resume`, and `--refresh`. The default run fills missing values for all seven extra angles while preserving verified local photos. Every accepted photo needs a commercial-use license, a matching make/model title with sibling-model conflicts rejected, landscape dimensions of at least 900px, and non-diagram imagery. Wikimedia requests are disabled unless `MEDIA_CONTACT_EMAIL` is set; the contact is sent only in the User-Agent. Openverse is skipped unless both OAuth variables are set. This fetcher does not query Unsplash. Pixabay is used only when `PIXABAY_API_KEY` is set. Missing optional credentials do not trigger authentication requests; with no configured provider, the command exits before processing the fleet. After a Commons 429/503, Wikimedia is disabled for the rest of that wave; healthy configured fallbacks continue through other slots, and a rate-limited fallback ends the wave with its provider named.

After every vehicle has a verified hero and all seven base angles, use `--alternate-count=392` to reach the 3,000-photo goal for the current 326-car fleet. The script assigns those alternate slots evenly across the fleet, stores their license/credit/source metadata in the existing angle map, and exposes them to the car-card gallery. Vehicles with incomplete base coverage do not receive alternates.

Set a public project contact inbox for the Wikimedia User-Agent. It is required only for Wikimedia requests, sent only in that HTTP header, and never written into manifests or caches. Pixabay and Coverr can run without the contact variable. Optional provider credentials are also read from the environment and never written into manifests:

```powershell
$env:MEDIA_CONTACT_EMAIL = 'your-contact-email'
$env:PIXABAY_API_KEY = 'your-pixabay-key'
$env:COVERR_API_KEY = 'your-coverr-key'
```

Provider quotas can change; respect the response headers. Pixabay is opt-in. Downloaded assets are cached locally and recorded only after validation. Photo credits show author, license, and source; Openverse photos also show "Made with Openverse".

## Terrain video

Preview a four-condition batch:

```powershell
npm run media:terrain -- --dry-run --limit=4
```

Optional stock-video credentials:

```powershell
$env:PIXABAY_API_KEY = 'your-pixabay-key'
$env:COVERR_API_KEY = 'your-coverr-key'
npm run media:terrain -- --limit=4
```

The fetcher reads both keys only from the environment, filters out premium and AI-generated Coverr results, validates secure landscape clips against the requested terrain, avoids reusing provider assets, honors rate limits and `Retry-After`, caches API responses locally for 24 hours, and downloads accepted videos into the project. It keeps below Pixabay's 100 requests per 60 seconds and Coverr Demo's 50 requests per hour. A Coverr attribution link is visible on the homepage and fleet page; the inspection viewer also displays the selected clip's author/license/source. Missing clips use the procedural day/night Canvas scene. No made-up media URLs are added.

## Optional generated clips

Export jobs only for cars with a verified, locally stored hero photo:

```powershell
npm run media:video:export
```

Upload `data/video-jobs` as a private Kaggle Dataset and attach it to `notebooks/kaggle-free-i2v.ipynb`. HunyuanVideo 1.5 is the default because it supports model CPU offload for smaller GPUs; set `PCY_COUNTRY_CODE` first, and use it only where its Tencent Community License permits. The license excludes the EU, UK, and South Korea. Wan 2.2 TI2V-5B is the Apache-2.0 alternative, but it can exceed a free T4's VRAM. Kaggle's available accelerator and weekly quota depend on the account and current capacity. LTX-2.3 is omitted because its current official model card uses a custom LTX license, not Apache-2.0. No hosted inference API is used.

Download the notebook's `generated-videos.zip` output and import it:

```powershell
npm run media:video:import -- --input=generated-videos.zip
```

The ZIP must include the notebook-produced `model-provenance.json`. The importer checks paths, matches region/model/scene against the registry, optimizes clips if `ffmpeg` is installed, extracts a poster when possible, and records the model/license/source in `media-manifest.json`.

## Current media coverage

The car manifest currently contains 326 local Commons hero entries and 17 angle entries (343 file entries, 340 unique file hashes). A stricter automated recheck currently passes 320 unique slots and flags 6 duplicate slots plus other model-title conflicts. The run attempted to fill missing angles on 12 flagships, but Commons returned a search-busy response before any photo was written; `PIXABAY_API_KEY` is not configured in this shell, so there was no fallback provider. The current 326-car fleet needs 2,608 base views; 2,288 verified views remain, plus 392 unique alternates to reach the 3,000-photo target. These counts use automated metadata/title/license checks and do not replace human visual review. The terrain manifest still has zero terrain videos, so all 22 terrain day/night slots use procedural Canvas fallbacks.
