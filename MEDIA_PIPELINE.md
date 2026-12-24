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

Preview the 12 regional flagships:

```powershell
npm run media:images -- --dry-run --flagships-only --limit=12 --angles=hero_34
```

Fetch a small real batch when providers are available:

```powershell
npm run media:images -- --flagships-only --limit=12 --angles=hero_34
```

Other selectors are `--region=germany`, `--slug=vehicle-slug`, `--limit=25`, `--resume`, and `--refresh`. The default run checks all eight photo angle slots. Every accepted angle needs a commercial-use license or a provider license that allows commercial use, a matching make/model title, landscape dimensions of at least 900px, and non-diagram imagery. Openverse is skipped unless both OAuth variables are set; Unsplash is skipped unless its access key is set. Missing optional credentials do not trigger authentication requests or retries. Commons remains first, and an unavailable, busy, rate-limited, or ineligible Commons result falls through to the next configured provider, including Pixabay. Requests honor `Retry-After`; long waits are surfaced rather than retried early.

Set a public project contact inbox for the Wikimedia User-Agent. It is required only for Wikimedia requests, sent only in that HTTP header, and never written into manifests or caches. Pixabay and Coverr can run without the contact variable. Optional provider credentials are also read from the environment and never written into manifests:

```powershell
$env:MEDIA_CONTACT_EMAIL = 'your-contact-email'
$env:PIXABAY_API_KEY = 'your-pixabay-key'
$env:COVERR_API_KEY = 'your-coverr-key'
```

Openverse anonymous quota can change; respect the response headers. Pixabay and Unsplash are opt-in. Unsplash images are not copied into the project, preserving its download/hotlink requirements. Downloaded assets are cached locally and recorded only after validation. Photo credits show author, license, and source; Openverse photos also show “Made with Openverse”.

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

The current manifests contain zero verified flagship photos and zero terrain videos. All 12 regional flagship photo slots and all 22 terrain day/night slots therefore use their procedural Canvas fallbacks. The manifests do not store per-candidate rejection reasons; check the fetcher output for license, resolution, crop, provider, and rate-limit skips on each run. This does not imply that remote providers are permanently unavailable.
