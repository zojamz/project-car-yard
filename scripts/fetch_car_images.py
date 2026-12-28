#!/usr/bin/env python3
"""Fetch verified, model-matched car photos from Wikimedia Commons.

Matching rules (see MEDIA_PIPELINE.md):
- Commons first; configured Openverse or Pixabay providers are fallbacks.
- A photo is accepted only when the file title matches the vehicle's make
  and model tokens, contains no diagram/toy/scale-model markers, is a
  landscape raster >= 900px wide, and carries a commercial-use license.
- Year in the title is scored: exact year bonus, far-off years penalised.
- Every accepted asset is recorded with license, credit and source page.
- Progress is checkpointed into data/media-manifest.json after each
  accepted photo. Resume preserves verified photos and fills missing angles.
- Duplicate sources/files and sibling-model title matches are rejected.
- Retry-After is respected; long waits and provider busy responses stop a
  wave cleanly after trying configured fallback providers.
No fabricated URLs: every URL comes from a live API response.
"""
import argparse
import io
import json
import os
import re
import sys
import time
import urllib.parse
import unicodedata
import urllib.error
import urllib.request
from pathlib import Path
import base64
import hashlib
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime

ROOT = Path(__file__).resolve().parent.parent
MANIFEST_PATH = ROOT / "data" / "media-manifest.json"
AUDIT_PATH = ROOT / "data" / "media-audit.json"
REGISTRY_JS = ROOT / "src/lib/media-manifest.js"
MEDIA_DIR = ROOT / "media" / "cars"
CACHE_DIR = ROOT / "data" / "media-cache"
USER_AGENT = None  # set from MEDIA_CONTACT_EMAIL when available
OPENVERSE_CLIENT_ID = None   # set from OPENVERSE_CLIENT_ID env
OPENVERSE_CLIENT_SECRET = None  # set from OPENVERSE_CLIENT_SECRET env
PIXABAY_API_KEY = None  # set from PIXABAY_API_KEY env; never logged or cached
WIKIMEDIA_DEFERRED = False  # one busy Commons response disables it for the rest of a wave

EXPECTED_REGIONS = ["germany", "usa", "japan", "china", "europe", "south-korea",
                    "india", "australia", "africa", "south-america", "eurasia", "middle-east-sea"]

# Canonical extra angles beyond the hero (front 3/4). For each we craft an
# angle-specific Commons query so every view shows the same vehicle.
ANGLE_QUERY_MODIFIERS = {
    "front": "front view",
    "rear": "rear view back",
    "left_side": "left side view",
    "right_side": "right side view",
    "engine": "engine bay",
    "trunk": "trunk boot luggage",
    "dashboard": "dashboard interior steering wheel",
}
CANONICAL_ANGLES = ["front", "rear", "left_side", "right_side", "engine", "trunk", "dashboard"]
ANGLE_ORDER = ["hero", "front", "left_side", "right_side", "rear", "dashboard", "trunk", "engine"]

EXCLUDE_MARKERS = ["diagram", "schematic", "blueprint", "drawing", "illustration",
                   "toy car", "scale model", "miniature", "diecast", "logo", "map of",
                   "brochure", "poster", "advertisement", "render", "cgi",
                   "singer", "zangeres", "concert", "sculpture", "statue"]
COMMERCIAL_RE = re.compile(
    r"(cc0|public domain|cc by(?!-?nc)|cc-by(?!-?nc)|pdm|gfdl|free art license|\bfal\b|pixabay(?: content)? license)", re.I
)
MAX_INLINE_RETRY_AFTER = 60


class RateLimitDeferred(RuntimeError):
    """A provider asked us to wait longer than one interactive wave should."""

    def __init__(self, status, retry_after=None, provider=None):
        self.status = status
        self.retry_after = retry_after
        self.provider = provider
        detail = f"{provider}: HTTP {status}" if provider else f"HTTP {status}"
        if retry_after is not None:
            detail += f"; Retry-After {retry_after:.0f}s"
        super().__init__(detail)


def retry_after_seconds(value, now=None):
    if value is None:
        return None
    value = str(value).strip()
    try:
        return max(0.0, float(value))
    except ValueError:
        pass
    try:
        when = parsedate_to_datetime(value)
        if when.tzinfo is None:
            when = when.replace(tzinfo=timezone.utc)
        current = now if now is not None else datetime.now(timezone.utc)
        if current.tzinfo is None:
            current = current.replace(tzinfo=timezone.utc)
        return max(0.0, (when - current).total_seconds())
    except (TypeError, ValueError, OverflowError):
        return None


def _retry_delay(err, attempt):
    retry_after = retry_after_seconds(err.headers.get("Retry-After"))
    if retry_after is not None and retry_after > MAX_INLINE_RETRY_AFTER:
        raise RateLimitDeferred(err.code, retry_after) from err
    if retry_after is not None:
        return retry_after
    return min(2 ** (attempt + 1), MAX_INLINE_RETRY_AFTER)


def slugify(s: str) -> str:
    s = s.replace("½", "-1-2")
    s = re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")
    return re.sub(r"-{2,}", "-", s)


def clean_model(model: str) -> str:
    return re.sub(r"\([^)]*\)", "", model).strip()


ROMAN_TOKENS = {"i": "1", "ii": "2", "iii": "3", "iv": "4", "v": "5",
                "vi": "6", "vii": "7", "viii": "8", "ix": "9", "x": "10"}


def fold_text(value: str) -> str:
    out = []
    for ch in unicodedata.normalize("NFKD", value or ""):
        if unicodedata.combining(ch):
            continue
        out.append({"\u0131": "i", "\u0142": "l", "\u00f8": "o", "\u00e6": "ae", "\u0153": "oe"}.get(ch, ch))
    return "".join(out)


def tokens(text: str):
    raw = [t for t in re.split(r"[^a-z0-9]+", fold_text(text).lower()) if t]
    return [ROMAN_TOKENS.get(tok, tok) if len(tok) > 1 else tok for tok in raw]


def http_get_json(url: str, headers=None, timeout=30):
    for attempt in range(3):
        try:
            req = urllib.request.Request(url, headers=headers or {"User-Agent": USER_AGENT or "ProjectCarYardMediaPipeline"})
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                return json.loads(resp.read().decode("utf-8", "replace"))
        except urllib.error.HTTPError as err:
            if err.code not in (429, 503):
                raise
            if attempt == 2:
                raise RateLimitDeferred(err.code, retry_after_seconds(err.headers.get("Retry-After"))) from err
            time.sleep(_retry_delay(err, attempt))


def http_get_bytes(url: str, timeout=60):
    for attempt in range(3):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT or "ProjectCarYardMediaPipeline"})
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                return resp.read(), resp.headers.get_content_type()
        except urllib.error.HTTPError as err:
            if err.code not in (429, 503):
                raise
            if attempt == 2:
                raise RateLimitDeferred(err.code, retry_after_seconds(err.headers.get("Retry-After"))) from err
            time.sleep(_retry_delay(err, attempt))


def cache_key(name: str) -> Path:
    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    return CACHE_DIR / (slugify(name) + ".json")


def cached_json(cache_name: str, url: str, headers=None):
    p = cache_key(cache_name)
    if p.exists():
        try:
            data = json.loads(p.read_text())
            if time.time() - data.get("_at", 0) < 24 * 3600 and not (isinstance(data.get("body"), dict) and data["body"].get("error")):
                return data["body"]
        except Exception:
            pass
    body = http_get_json(url, headers=headers)
    if isinstance(body, dict) and body.get("error"):
        # Never cache API error payloads (rate-limit / maxlag) for 24h.
        error = body.get("error")
        code = str(error.get("code", "") if isinstance(error, dict) else "").casefold()
        status = error.get("status") if isinstance(error, dict) else body.get("status")
        if code in {"cirrussearch-too-busy-error", "maxlag", "ratelimited", "readonly"} or status in (429, 503):
            raise RateLimitDeferred(503)
        raise RuntimeError("API returned an error response")
    p.write_text(json.dumps({"_at": time.time(), "body": body}))
    return body


# --------------------------------------------------------------------------
# Fleet loading (reuse the browser data files via a tiny Node-free parse is
# fragile, so shell out to node once to dump the fleet as JSON).
# --------------------------------------------------------------------------
def load_fleet():
    import subprocess, tempfile
    dump = """
const fs=require('fs'),vm=require('vm'),path=require('path');
const root=process.argv[2];
const s={window:{},console}; s.window=s; vm.createContext(s);
for (const f of ['germany','usa','japan','china','europe','south-korea','india','australia','africa','south-america','eurasia','middle-east-sea'])
  vm.runInContext(fs.readFileSync(path.join(root,'src/data/cars/'+f+'.js'),'utf8'),s);
vm.runInContext(fs.readFileSync(path.join(root,'src/data/cars/index.js'),'utf8'),s);
console.log(JSON.stringify(s.window.NyumbaFleet.vehicles));
"""
    with tempfile.NamedTemporaryFile("w", suffix=".js", delete=False) as tf:
        tf.write(dump)
        script = tf.name
    try:
        out = subprocess.run(["node", script, str(ROOT)], capture_output=True, text=True, timeout=60, check=True)
        return json.loads(out.stdout.strip().splitlines()[-1])
    finally:
        os.unlink(script)


def load_manifest():
    if MANIFEST_PATH.exists():
        try:
            m = json.loads(MANIFEST_PATH.read_text())
            return {"vehicles": m.get("vehicles", {}), "terrain": m.get("terrain", {}),
                    "updatedAt": m.get("updatedAt", "")}
        except Exception:
            pass
    return {"vehicles": {}, "terrain": {}, "updatedAt": ""}


def save_manifest(manifest):
    MANIFEST_PATH.parent.mkdir(parents=True, exist_ok=True)
    manifest["updatedAt"] = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
    MANIFEST_PATH.write_text(json.dumps(manifest, indent=2) + "\n")


def save_audit(audit):
    AUDIT_PATH.parent.mkdir(parents=True, exist_ok=True)
    AUDIT_PATH.write_text(json.dumps(audit, indent=2) + "\n")


def commons_candidates(query: str, with_filetype: bool = True):
    global WIKIMEDIA_DEFERRED
    if WIKIMEDIA_DEFERRED or not os.environ.get("MEDIA_CONTACT_EMAIL", "").strip():
        return []
    params = {
        "action": "query", "format": "json", "generator": "search",
        "gsrsearch": (f"filetype:bitmap {query}" if with_filetype else query), "gsrnamespace": "6", "gsrlimit": "12",
        "prop": "imageinfo", "iiprop": "url|size|mime|extmetadata", "iiurlwidth": "1280",
    }
    url = "https://commons.wikimedia.org/w/api.php?" + urllib.parse.urlencode(params)
    try:
        data = cached_json("commons-" + query, url,
                           headers={"User-Agent": USER_AGENT or "ProjectCarYardMediaPipeline"})
    except RateLimitDeferred as err:
        WIKIMEDIA_DEFERRED = True
        raise RateLimitDeferred(err.status, err.retry_after, "Wikimedia Commons") from err
    pages = (data.get("query") or {}).get("pages") or {}
    out = []
    for page in pages.values():
        infos = page.get("imageinfo") or []
        if not infos:
            continue
        info = infos[0]
        out.append({"page": page, "info": info})
    return out


def strip_html(text: str) -> str:
    return re.sub(r"<[^>]+>", "", text or "").strip()



DESCRIPTOR_TOKENS = {"type", "series", "generation", "gen", "the"}


EXT_DESCRIPTOR_TOKENS = {"lorry", "truck", "tractor", "tipper", "flatbed", "pickup", "phev",
                         "bev", "hev", "prime", "mover", "heavy", "light",
                         "medium", "box"}


def _identity_tokens_for(raw, relaxed=False):
    toks = []
    for idx, tok in enumerate(raw):
        if tok in DESCRIPTOR_TOKENS:
            continue
        if relaxed and tok in EXT_DESCRIPTOR_TOKENS:
            continue
        if relaxed and len(tok) == 1 and not tok.isdigit() and idx + 1 < len(raw) and raw[idx + 1] in DESCRIPTOR_TOKENS:
            continue  # "C-Series" style letter is a range marker, not nameplate
        if tok.isdigit() and 1900 <= int(tok) <= 2099:
            continue
        if len(tok) < 2 and not tok.isdigit():
            # Keep class/type letters in names such as S-Class and F-Type.
            next_is_qualifier = idx + 1 < len(raw) and raw[idx + 1] in {"class", "type"}
            prev = raw[idx - 1] if idx > 0 else ""
            if not next_is_qualifier and (idx == 0 or prev in DESCRIPTOR_TOKENS or len(prev) < 2):
                continue
        if tok.isdigit() and len(tok) == 1 and idx > 0:
            prev = raw[idx - 1]
            # generation tag after a descriptor word ("Beetle Type 1") -> drop
            # long-suffix digit ("... Phase III" -> 3) -> drop
            # but a digit right after the head nameplate is identity ("Ioniq 6", "VF 8")
            if prev in DESCRIPTOR_TOKENS:
                continue
            if sum(1 for x in toks if not x.isdigit()) >= 2:
                continue
        toks.append(tok)
    if not toks:
        # every token filtered (e.g. Jaguar F-Type R): fall back to the raw
        # nameplate letters/numbers minus descriptors and years
        toks = [tok for tok in raw
                if tok not in DESCRIPTOR_TOKENS
                and not (relaxed and tok in EXT_DESCRIPTOR_TOKENS)
                and not (tok.isdigit() and 1900 <= int(tok) <= 2099)]
    return toks


def model_alternatives(vehicle):
    """(tokens, require_make) alternatives. Slash sides and parenthesised
    aliases are alternatives; relaxed sets additionally drop body/weight
    descriptors (lorry, tipper, PHEV...) and therefore require the make."""
    model = vehicle["model"]
    strict = []
    for side in clean_model(model).split("/"):
        toks = _identity_tokens_for(tokens(side))
        if toks and toks not in strict:
            strict.append(toks)
    if not strict:
        combined = _identity_tokens_for(tokens(clean_model(model).replace("/", " ")))
        if combined:
            strict.append(combined)
    for paren in re.findall(r"\(([^)]*)\)", model):
        toks = _identity_tokens_for(tokens(paren))
        if toks and toks not in strict:
            strict.append(toks)
    alts = [(toks, False) for toks in strict]
    relaxed = []
    for side in clean_model(model).split("/"):
        toks = _identity_tokens_for(tokens(side), relaxed=True)
        if toks and toks not in strict and toks not in relaxed:
            relaxed.append(toks)
    for paren in re.findall(r"\(([^)]*)\)", model):
        toks = _identity_tokens_for(tokens(paren), relaxed=True)
        if toks and toks not in strict and toks not in relaxed:
            relaxed.append(toks)
    alts.extend((toks, True) for toks in relaxed)
    return alts


def model_identity_tokens(vehicle):
    alts = model_alternatives(vehicle)
    strict = [toks for toks, req in alts if not req]
    pool = strict or [toks for toks, _ in alts]
    return max(pool, key=len) if pool else []


def _tokens_ok(vehicle, model_toks, low, title_tokens, squashed_title, require_make=False):
    if not model_toks:
        return False
    matched = []
    for _i, tok in enumerate(model_toks):
        if tok in title_tokens:
            matched.append(True)
        elif tok.isdigit() and len(tok) == 1 and _i > 0:
            # single digit must sit next to its head token ("vf8", "ioniq6"),
            # not merely occur somewhere in the title (years/photo ids)
            matched.append((model_toks[_i - 1] + tok) in squashed_title)
        elif len(tok) <= 3 and tok.isalpha():
            # short alpha tokens need a token boundary or a compound neighbour
            # ("fit" must not match "Fitzgerald"; UNI-K needs its K)
            hit = False
            if _i > 0 and (model_toks[_i - 1] + tok) in squashed_title:
                hit = True
            if _i + 1 < len(model_toks) and (tok + model_toks[_i + 1]) in squashed_title:
                hit = True
            matched.append(hit)
        else:
            matched.append(tok in squashed_title)
    if not matched[0]:
        # squashed head token (e.g. LandCruiser) counts as present
        if model_toks[0] not in squashed_title and "".join(model_toks[:2]) not in squashed_title:
            return False
    make_low = vehicle["make"].lower()
    make_tokens = tokens(vehicle["make"])
    make_present = (
        make_low in low
        or (make_tokens and all(tok in title_tokens for tok in make_tokens))
        or re.sub(r"[^a-z0-9]", "", make_low) in squashed_title
        or (make_tokens and make_tokens[0] == "volkswagen" and "vw" in title_tokens)
    )
    effective_make = make_present
    if require_make:
        effective_make = make_present or (make_tokens and make_tokens[0] in title_tokens)
        if not effective_make:
            return False
    if len(model_toks) == 1 and not effective_make:
        return False
    if len(model_toks) <= 3:
        return all(matched)
    need = -(-len(model_toks) // 2)  # ceil(n/2)
    return sum(1 for m in matched if m) >= need


def identity_ok(vehicle, title):
    """Hard identity gate: the photo title must actually be this model.
    - any slash/paren alternative nameplate may match
    - single-token models also require the make (Granite/Brasilia traps)
    - the head model token must be present
    - <=3-token models need every token; longer names need >= ceil(n/2)
    """
    low = (title or "").lower()
    title_tokens = set(tokens(title or ""))
    squashed_title = re.sub(r"[^a-z0-9]", "", low)
    return any(
        _tokens_ok(vehicle, alt, low, title_tokens, squashed_title, req_make)
        for alt, req_make in model_alternatives(vehicle)
    )


def sibling_model_conflict(vehicle, title, fleet):
    own = [set(toks) for toks, _ in model_alternatives(vehicle)]
    for other in fleet or []:
        if other.get("slug") == vehicle.get("slug") or other.get("make", "").casefold() != vehicle.get("make", "").casefold():
            continue
        other_alts = [set(toks) for toks, _ in model_alternatives(other)]
        if any(other_tokens and any(other_tokens <= own_tokens for own_tokens in own) for other_tokens in other_alts):
            continue
        if identity_ok(other, title):
            return other
    return None


def score_candidate(vehicle, cand, fleet=None, angle=None):
    page, info = cand["page"], cand["info"]
    title = page.get("title", "")
    low = title.lower()
    if any(m in low for m in EXCLUDE_MARKERS) or (angle != "dashboard" and "interior" in low):
        return -100, "excluded marker"
    mime = info.get("mime", "")
    if mime not in ("image/jpeg", "image/png"):
        return -100, f"non-photo mime {mime}"
    w, h = info.get("width", 0), info.get("height", 0)
    if w < 900 or w <= h:
        return -100, f"size {w}x{h}"

    if not identity_ok(vehicle, title):
        return -100, "identity gate"
    sibling = sibling_model_conflict(vehicle, title, fleet)
    if sibling:
        return -100, f"sibling model conflict: {sibling.get('model', '')}"
    model_clean = clean_model(vehicle["model"])
    model_low = model_clean.lower()
    make_low = vehicle["make"].lower()
    title_tokens = set(tokens(title))
    score = 0
    # Full model phrase in title (strongest signal)
    if model_low in low:
        score += 55
    # Distinctive model tokens present (proportional, alternatives-aware)
    squashed_title = re.sub(r"[^a-z0-9]", "", low)
    best_ratio = 0.0
    phrase_hit = False
    for alt_toks, _req in model_alternatives(vehicle):
        if not alt_toks:
            continue
        m = sum(1 for tok in alt_toks if tok in title_tokens)
        best_ratio = max(best_ratio, m / len(alt_toks))
        if " ".join(alt_toks) in low or "".join(alt_toks) in squashed_title:
            phrase_hit = True
    score += round(35 * best_ratio)
    if phrase_hit:
        score += 30
    # Make present
    if make_low in low or all(t in title_tokens for t in tokens(vehicle["make"])):
        score += 20
    # Year handling
    years = [int(y) for y in re.findall(r"\b(19\d{2}|20\d{2})\b", title)]
    vy = vehicle.get("year")
    if years and vy:
        if vy in years:
            score += 25
        elif min(abs(vy - y) for y in years) <= 2:
            score += 8
        else:
            score -= 35
    # Resolution bonus (capped)
    score += min(10, w // 400)
    # Prefer jpeg originals slightly
    if mime == "image/jpeg":
        score += 3
    return score, "ok"


def license_of(info):
    meta = info.get("extmetadata") or {}
    lic = ((meta.get("LicenseShortName") or {}).get("value") or "").strip()
    return lic


def credit_of(info, page):
    meta = info.get("extmetadata") or {}
    artist = strip_html((meta.get("Artist") or {}).get("value") or "")
    return artist or page.get("title", "").replace("File:", "")


def normalized_jpeg_bytes(data: bytes):
    """Return a validated landscape JPEG or None for an undersized/cropped image."""
    try:
        from PIL import Image
        img = Image.open(io.BytesIO(data))
        img.load()
        if img.width < 900 or img.width <= img.height:
            return None
        if img.mode != "RGB":
            img = img.convert("RGB")
        if img.width > 1280:
            img = img.resize((1280, round(img.height * 1280 / img.width)), Image.LANCZOS)
        output = io.BytesIO()
        img.save(output, "JPEG", quality=82, optimize=True)
        return output.getvalue()
    except Exception as e:
        print(f"    image processing failed: {e}", flush=True)
        return None


def normalize_to_jpeg(data: bytes, dest: Path):
    """Ensure dest is a <=1280w JPEG with landscape dimensions >=900px."""
    normalized = normalized_jpeg_bytes(data)
    if normalized is None:
        return False
    dest.parent.mkdir(parents=True, exist_ok=True)
    dest.write_bytes(normalized)
    return True


def source_key(value):
    if not value:
        return ""
    clean, _fragment = urllib.parse.urldefrag(str(value).strip())
    return clean.rstrip("/").casefold()


def file_sha256(path):
    digest = hashlib.sha256()
    try:
        with Path(path).open("rb") as stream:
            for chunk in iter(lambda: stream.read(1024 * 1024), b""):
                digest.update(chunk)
    except OSError:
        return ""
    return digest.hexdigest()


def regenerate_registry_js(manifest):
    registry = {
        "vehicles": manifest.get("vehicles", {}),
        "terrain": manifest.get("terrain", {}),
        "updatedAt": manifest.get("updatedAt") or None,
    }
    body = f"""/* Project Car Yard — media manifest registry (GENERATED by
 * scripts/fetch_car_images.py from data/media-manifest.json — do not edit
 * by hand; re-run `npm run media:images` to regenerate).
 * Every populated slot carries its own license, credit and source.
 * Empty slots fall back to procedural Canvas scenes.
 */
(function () {{
    'use strict';

    var EMPTY = {{
        heroImage: null,
        thumbImage: null,
        angles: {{}},
        povs: {{}},
        videos: {{}},
        model3dUrl: null,
        license: null,
        credit: null,
        source: null
    }};

    var registry = {json.dumps(registry, indent=4)};

    function getVehicleMedia(vehicle) {{
        if (!vehicle) return EMPTY;
        var entry = registry.vehicles[vehicle.slug];
        if (!entry) return EMPTY;
        return {{
            heroImage: entry.heroImage || null,
            thumbImage: entry.thumbImage || null,
            angles: entry.angles || {{}},
            povs: entry.povs || {{}},
            videos: entry.videos || {{}},
            model3dUrl: entry.model3dUrl || null,
            license: entry.license || null,
            credit: entry.credit || null,
            source: entry.source || null
        }};
    }}

    function getTerrainMedia(condition, timeOfDay) {{
        var key = condition + ':' + timeOfDay;
        return registry.terrain[key] || null;
    }}

    function hasPhoto(vehicle) {{
        var media = getVehicleMedia(vehicle);
        return Boolean(media.heroImage || media.thumbImage);
    }}

    function hasVideo(vehicle) {{
        var media = getVehicleMedia(vehicle);
        return Object.keys(media.videos || {{}}).length > 0;
    }}

    function creditText(vehicle) {{
        var media = getVehicleMedia(vehicle);
        if (!media.credit) return '';
        return media.credit + (media.license ? ' \\u00b7 ' + media.license : '');
    }}

    window.NyumbaMedia = {{
        registry: registry,
        getVehicleMedia: getVehicleMedia,
        getTerrainMedia: getTerrainMedia,
        hasPhoto: hasPhoto,
        hasVideo: hasVideo,
        creditText: creditText,
        verifiedPhotoCount: function () {{
            return Object.keys(registry.vehicles).filter(function (slug) {{
                var entry = registry.vehicles[slug];
                return entry && (entry.heroImage || entry.thumbImage);
            }}).length;
        }}
    }};
}})();
"""
    REGISTRY_JS.write_text(body)



def wiki_article_candidates(vehicle):
    """Second pass: images listed on the model's Wikipedia article."""
    if WIKIMEDIA_DEFERRED or not os.environ.get("MEDIA_CONTACT_EMAIL", "").strip():
        return []
    make, model = vehicle["make"], clean_model(vehicle["model"]).strip()
    toks = [tok for tok in tokens(model) if len(tok) >= 2] or tokens(model)
    titles = []
    for cand in [f"{make} {model}", f"{make} {' '.join(toks[:3])}", model,
                 f"{make} {toks[-1]}" if toks else make,
                 f"{make} {toks[0]}" if toks else make]:
        if cand and cand not in titles:
            titles.append(cand)
    files = []
    for title in titles:
        params = {"action": "query", "format": "json", "titles": title, "prop": "images", "imlimit": "40"}
        url = "https://en.wikipedia.org/w/api.php?" + urllib.parse.urlencode(params)
        try:
            data = cached_json("wiki-images-" + title, url)
        except RateLimitDeferred as err:
            raise RateLimitDeferred(err.status, err.retry_after, "Wikimedia") from err
        except Exception:
            continue
        for page in ((data.get("query") or {}).get("pages") or {}).values():
            if "missing" in page:
                continue
            for im in page.get("images") or []:
                ft = im.get("title", "")
                if ft.lower().endswith((".jpg", ".jpeg", ".png")) and ft not in files:
                    files.append(ft)
        if files:
            break
        time.sleep(0.12)
    if not files:
        return []
    # Batch imageinfo for those Commons files.
    params = {"action": "query", "format": "json", "titles": "|".join(files[:30]),
              "prop": "imageinfo", "iiprop": "url|size|mime|extmetadata", "iiurlwidth": "1280"}
    url = "https://commons.wikimedia.org/w/api.php?" + urllib.parse.urlencode(params)
    try:
        data = cached_json("wiki-fileinfo-" + (files[0] if files else "none"), url)
    except RateLimitDeferred as err:
        raise RateLimitDeferred(err.status, err.retry_after, "Wikimedia Commons") from err
    except Exception:
        return []
    out = []
    for page in ((data.get("query") or {}).get("pages") or {}).values():
        infos = page.get("imageinfo") or []
        if infos:
            out.append({"page": page, "info": infos[0]})
    return out


def openverse_candidates(query: str):
    """Search Openverse for a vehicle image. Returns Commons-style candidate
    dicts with page/title and info (url, width, height, mime, license, credit)."""
    if not OPENVERSE_CLIENT_ID or not OPENVERSE_CLIENT_SECRET:
        return []
    ov_cache_name = "openverse-" + slugify(query)
    p = cache_key(ov_cache_name)
    if p.exists():
        try:
            data = json.loads(p.read_text())
            if time.time() - data.get("_at", 0) < 24 * 3600:
                return data["body"]
        except Exception:
            pass
    auth = base64.b64encode(f"{OPENVERSE_CLIENT_ID}:{OPENVERSE_CLIENT_SECRET}".encode()).decode()
    params = {"q": query, "page_size": "10", "license_type": "all", "mime_type": "image"}
    url = "https://api.openverse.org/v1/images/?" + urllib.parse.urlencode(params)
    try:
        req = urllib.request.Request(url, headers={"Authorization": f"Basic {auth}", "User-Agent": USER_AGENT or "ProjectCarYardMediaPipeline"})
        with urllib.request.urlopen(req, timeout=30) as resp:
            body = json.loads(resp.read().decode("utf-8", "replace"))
    except urllib.error.HTTPError as err:
        if err.code in (429, 503):
            raise RateLimitDeferred(err.code, retry_after_seconds(err.headers.get("Retry-After")), "Openverse") from err
        raise
    except Exception:
        return []
    p.write_text(json.dumps({"_at": time.time(), "body": body}))
    out = []
    for res in body.get("results", []) or []:
        out.append({
            "page": {"title": res.get("title", "")},
            "info": {
                "url": res.get("url"),
                "width": res.get("width", 0),
                "height": res.get("height", 0),
                "mime": res.get("mime_type", "image/jpeg"),
                "extmetadata": {
                    "LicenseShortName": {"value": res.get("license", "") or ""},
                    "Artist": {"value": res.get("creator", "") or ""},
                },
            },
        })
    return out


def pixabay_candidates(query: str):
    """Search Pixabay only when its key is configured in the environment."""
    if not PIXABAY_API_KEY:
        return []
    params = {
        "key": PIXABAY_API_KEY,
        "q": query,
        "image_type": "photo",
        "orientation": "horizontal",
        "safesearch": "true",
        "min_width": "900",
        "per_page": "20",
    }
    url = "https://pixabay.com/api/?" + urllib.parse.urlencode(params)
    try:
        body = cached_json("pixabay-" + slugify(query), url,
                           headers={"User-Agent": USER_AGENT or "ProjectCarYardMediaPipeline"})
    except RateLimitDeferred as err:
        raise RateLimitDeferred(err.status, err.retry_after, "Pixabay") from err
    except urllib.error.HTTPError as err:
        raise RuntimeError(f"Pixabay HTTP {err.code}") from None
    except Exception as err:
        raise RuntimeError(f"Pixabay request failed ({type(err).__name__})") from None

    out = []
    for hit in body.get("hits", []) or []:
        tags = str(hit.get("tags") or "").strip()
        title = f"File:{tags}" if tags else ""
        page_url = hit.get("pageURL") or ""
        image_url = hit.get("largeImageURL") or hit.get("webformatURL") or ""
        if not title or not page_url or not image_url:
            continue
        out.append({
            "page": {"title": title},
            "info": {
                "url": image_url,
                "thumburl": image_url,
                "descriptionurl": page_url,
                "width": hit.get("imageWidth", 0),
                "height": hit.get("imageHeight", 0),
                "mime": "image/jpeg",
                "extmetadata": {
                    "LicenseShortName": {"value": "Pixabay Content License"},
                    "Artist": {"value": hit.get("user", "")},
                },
            },
        })
    return out


def candidate_source_key(cand):
    info = cand.get("info") or {}
    return source_key(info.get("descriptionurl") or info.get("url"))


def find_photo_pass2(vehicle, fleet=None, exclude_sources=None):
    best = None
    sources = []
    try:
        sources += wiki_article_candidates(vehicle)
    except RateLimitDeferred:
        raise
    except Exception as e:
        print(f"    wiki pass failed: {e}", flush=True)
    toks = [tok for tok in tokens(clean_model(vehicle["model"])) if len(tok) >= 2]
    intitle_queries = []
    if toks:
        intitle_queries.append(f"intitle:{toks[-1]} {vehicle['make']}")
        if len(toks) > 1:
            intitle_queries.append(f"intitle:{toks[0]} intitle:{toks[1]}")
    for q in intitle_queries:
        try:
            sources += commons_candidates(q, with_filetype=True)
        except RateLimitDeferred:
            raise
        except Exception:
            pass
        time.sleep(0.12)
    for cand in sources:
        if candidate_source_key(cand) in (exclude_sources or set()):
            continue
        s, why = score_candidate(vehicle, cand, fleet)
        if s > 0 and (best is None or s > best[0]):
            best = (s, cand, why)
    return best

def queries_for(vehicle):
    make, model = vehicle["make"], clean_model(vehicle["model"])
    toks = [tok for tok in tokens(model) if len(tok) >= 2
            and tok not in DESCRIPTOR_TOKENS and tok not in EXT_DESCRIPTOR_TOKENS]
    if not toks:
        toks = [tok for tok in tokens(model) if tok not in DESCRIPTOR_TOKENS] or tokens(model)
    core = " ".join(toks[:3])
    year = vehicle.get("year")
    pairs = []
    if year:
        pairs.append((f"{make} {core} {year}", True))
    pairs.append((f"{make} {core}", True))
    pairs.append((f"{make} {model}", True))
    pairs.append((f"{make} {core}", False))
    for paren in re.findall(r"\(([^)]*)\)", vehicle["model"]):
        pairs.append((f"{make} {paren.strip()}", True))
    pairs.append((core, True))
    pairs.append((f"{make} {toks[0]}" if toks else make, True))
    if len(toks) > 1:
        pairs.append((f"{make} {' '.join(toks[:2])}", True))
    seen, out = set(), []
    for q, ft in pairs:
        if (q, ft) not in seen:
            seen.add((q, ft))
            out.append((q, ft))
    return out


def _score_provider_candidates(vehicle, candidates, fleet, exclude_sources, angle=None, minimum=45):
    best = None
    for cand in candidates:
        key = candidate_source_key(cand)
        if not key or key in (exclude_sources or set()):
            continue
        score, why = score_candidate(vehicle, cand, fleet, angle=angle)
        if score >= minimum and (best is None or score > best[0]):
            best = (score, cand, why)
    return best


def find_photo(vehicle, dry_run=False, fleet=None, exclude_sources=None):
    best = None
    tried = []
    commons_deferred = None
    for query, with_filetype in queries_for(vehicle):
        tried.append(query)
        try:
            candidates = commons_candidates(query, with_filetype=with_filetype)
        except RateLimitDeferred as err:
            commons_deferred = err
            break
        except Exception as e:
            print(f"    commons query failed ({query}): {e}", flush=True)
            continue
        candidate = _score_provider_candidates(vehicle, candidates, fleet, exclude_sources)
        if candidate and (best is None or candidate[0] > best[0]):
            best = candidate
        if best and best[0] >= 95:
            break
        time.sleep(0.12)

    if not commons_deferred and (not best or best[0] < 45):
        try:
            best2 = find_photo_pass2(vehicle, fleet, exclude_sources)
            if best2 and (best is None or best2[0] > best[0]):
                best = best2
                tried.append("(pass2: wikipedia/intitle)")
        except RateLimitDeferred as err:
            commons_deferred = err
        except Exception as e:
            print(f"    pass2 failed: {e}", flush=True)

    if not best or best[0] < 45:
        make, model = vehicle["make"], clean_model(vehicle["model"])
        year = vehicle.get("year")
        fallback_queries = ([f"{make} {model} {year}"] if year else []) + [f"{make} {model}"]
        fallback_configured = bool(
            (OPENVERSE_CLIENT_ID and OPENVERSE_CLIENT_SECRET) or PIXABAY_API_KEY
        )
        fallback_deferred = None
        for provider_name, provider in (("openverse", openverse_candidates), ("pixabay", pixabay_candidates)):
            provider_deferred = None
            for query in dict.fromkeys(fallback_queries):
                tried.append(f"({provider_name}: {query})")
                try:
                    candidates = provider(query)
                except RateLimitDeferred as err:
                    provider_deferred = err
                    break
                except Exception as e:
                    print(f"    {provider_name} fallback failed ({type(e).__name__})", flush=True)
                    continue
                candidate = _score_provider_candidates(vehicle, candidates, fleet, exclude_sources)
                if candidate and (best is None or candidate[0] > best[0]):
                    best = candidate
            if best and best[0] >= 45:
                break
            if provider_deferred:
                fallback_deferred = provider_deferred
        if (not best or best[0] < 45) and fallback_deferred:
            raise fallback_deferred
        if (not best or best[0] < 45) and commons_deferred and not fallback_configured:
            raise commons_deferred
    return best, tried


def fetch_angle(vehicle, angle, hero_score, dry_run=False, fleet=None,
                exclude_sources=None, exclude_hashes=None, slot_name=None):
    """Fetch a missing angle without reusing an already referenced photo."""
    mod = ANGLE_QUERY_MODIFIERS.get(angle, angle.replace("_", " "))
    make, model = vehicle["make"], clean_model(vehicle["model"])
    year = vehicle.get("year")
    core_toks = [t for t in tokens(model) if len(t) >= 2 and t not in DESCRIPTOR_TOKENS and t not in EXT_DESCRIPTOR_TOKENS]
    if not core_toks:
        core_toks = [t for t in tokens(model) if t not in DESCRIPTOR_TOKENS] or tokens(model)
    core = " ".join(core_toks[:3])
    queries = ([f"{make} {core} {year} {mod}"] if year else []) + [f"{make} {core} {mod}", f"{make} {model} {mod}"]
    candidates = {}
    commons_deferred = None
    for query in dict.fromkeys(queries):
        try:
            found = commons_candidates(query, with_filetype=True)
        except RateLimitDeferred as err:
            commons_deferred = err
            break
        except Exception as e:
            print(f"    commons angle query failed ({angle}): {e}", flush=True)
            continue
        for cand in found:
            key = candidate_source_key(cand)
            if not key or key in (exclude_sources or set()):
                continue
            score, why = score_candidate(vehicle, cand, fleet, angle=angle)
            if score >= 40 and COMMERCIAL_RE.search(license_of(cand["info"]) or ""):
                if key not in candidates or score > candidates[key][0]:
                    candidates[key] = (score, cand, why)
        time.sleep(0.12)

    if not candidates:
        fallback_queries = ([f"{make} {model} {year} {mod}"] if year else []) + [f"{make} {model} {mod}"]
        fallback_configured = bool(
            (OPENVERSE_CLIENT_ID and OPENVERSE_CLIENT_SECRET) or PIXABAY_API_KEY
        )
        fallback_deferred = None
        for provider_name, provider in (("openverse", openverse_candidates), ("pixabay", pixabay_candidates)):
            provider_deferred = None
            for query in dict.fromkeys(fallback_queries):
                try:
                    found = provider(query)
                except RateLimitDeferred as err:
                    provider_deferred = err
                    break
                except Exception as e:
                    print(f"    {provider_name} angle fallback failed ({type(e).__name__})", flush=True)
                    continue
                for cand in found:
                    key = candidate_source_key(cand)
                    if not key or key in (exclude_sources or set()):
                        continue
                    score, why = score_candidate(vehicle, cand, fleet, angle=angle)
                    if score >= 40 and COMMERCIAL_RE.search(license_of(cand["info"]) or ""):
                        if key not in candidates or score > candidates[key][0]:
                            candidates[key] = (score, cand, why)
                time.sleep(0.2)
            if candidates:
                break
            if provider_deferred:
                fallback_deferred = provider_deferred

    if not candidates and fallback_deferred:
        raise fallback_deferred
    if not candidates and commons_deferred and not fallback_configured:
        raise commons_deferred
    for score, cand, _why in sorted(candidates.values(), key=lambda item: item[0], reverse=True):
        page, info = cand["page"], cand["info"]
        lic = license_of(info)
        source = info.get("descriptionurl") or info.get("url")
        if not source:
            continue
        credit = credit_of(info, page)
        thumb_url = info.get("thumburl") or info.get("url")
        slot = slot_name or angle
        rel = f"media/cars/{vehicle['slug']}/{slot}.jpg"
        if dry_run or args_global.dry_run:
            return {
                "src": rel, "license": lic, "credit": credit, "source": source,
                "matchScore": score, "matchedTitle": page.get("title"),
                "width": info.get("width"), "height": info.get("height"),
            }
        try:
            data, _ = http_get_bytes(thumb_url)
        except RateLimitDeferred as err:
            host = source.casefold()
            provider = "Pixabay image download" if "pixabay.com" in host else "photo image download"
            raise RateLimitDeferred(err.status, err.retry_after, provider) from err
        except Exception as e:
            print(f"    angle {angle}: download failed ({type(e).__name__})", flush=True)
            continue
        normalized = normalized_jpeg_bytes(data)
        if normalized is None:
            print(f"    angle {angle}: rejected: resolution or landscape crop", flush=True)
            continue
        digest = hashlib.sha256(normalized).hexdigest()
        if digest in (exclude_hashes or set()):
            continue
        dest = ROOT / rel
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_bytes(normalized)
        if exclude_sources is not None:
            exclude_sources.add(source_key(source))
        if exclude_hashes is not None:
            exclude_hashes.add(digest)
        return {
            "src": rel, "license": lic, "credit": credit, "source": source,
            "matchScore": score, "matchedTitle": page.get("title"),
            "width": info.get("width"), "height": info.get("height"),
        }
    return None


# Dry-run flag accessible to fetch_angle (set in main before the vehicle loop).
class _G:
    dry_run = False
args_global = _G()



def fetch_vehicles(args):
    vehicles = load_fleet()
    if args.flagships_only:
        # flagship slugs resolved via node dump order: first per region is not
        # reliable, so recompute from index.js REGIONS through the same dump:
        import subprocess, tempfile
        dump = """
const fs=require('fs'),vm=require('vm'),path=require('path');
const root=process.argv[2]; const s={window:{},console}; s.window=s; vm.createContext(s);
for (const f of ['germany','usa','japan','china','europe','south-korea','india','australia','africa','south-america','eurasia','middle-east-sea'])
  vm.runInContext(fs.readFileSync(path.join(root,'src/data/cars/'+f+'.js'),'utf8'),s);
vm.runInContext(fs.readFileSync(path.join(root,'src/data/cars/index.js'),'utf8'),s);
console.log(JSON.stringify(s.window.NyumbaFleet.regions.map(r=>r.flagship)));
"""
        with tempfile.NamedTemporaryFile("w", suffix=".js", delete=False) as tf:
            tf.write(dump); script = tf.name
        try:
            out = subprocess.run(["node", script, str(ROOT)], capture_output=True, text=True, timeout=60, check=True)
            flags = set(json.loads(out.stdout.strip().splitlines()[-1]))
        finally:
            os.unlink(script)
        vehicles = [v for v in vehicles if v["slug"] in flags]
    if args.region:
        vehicles = [v for v in vehicles if v["region"] == args.region]
    if args.slug:
        vehicles = [v for v in vehicles if v["slug"] == args.slug]
    if args.offset:
        vehicles = vehicles[max(0, args.offset):]
    if args.limit:
        vehicles = vehicles[: args.limit]
    return vehicles


def manifest_slot_records(manifest):
    for slug, entry in (manifest.get("vehicles") or {}).items():
        if entry.get("heroImage"):
            yield slug, "hero", entry.get("heroImage"), entry
        for angle, meta in (entry.get("angles") or {}).items():
            if isinstance(meta, dict) and meta.get("src"):
                yield slug, angle, meta.get("src"), meta


def manifest_duplicate_slots(manifest):
    by_digest, by_source = {}, {}
    for slug, angle, rel, meta in manifest_slot_records(manifest):
        path = ROOT / rel
        digest = file_sha256(path) if path.is_file() else ""
        source = source_key(meta.get("source"))
        slot = (slug, angle)
        if digest:
            by_digest.setdefault(digest, []).append(slot)
        if source:
            by_source.setdefault(source, []).append(slot)
    duplicates = set()
    for group in [*by_digest.values(), *by_source.values()]:
        if len(group) > 1:
            duplicates.update(group)
    return duplicates


def manifest_exclusions(manifest):
    sources, hashes = set(), set()
    for _slug, _angle, rel, meta in manifest_slot_records(manifest):
        source = source_key(meta.get("source"))
        if source:
            sources.add(source)
        path = ROOT / rel
        digest = file_sha256(path) if path.is_file() else ""
        if digest:
            hashes.add(digest)
    return sources, hashes


def verified_media_slot(vehicle, meta, rel, fleet):
    if not isinstance(meta, dict) or not rel:
        return False
    path = ROOT / rel
    if not path.is_file():
        return False
    if not COMMERCIAL_RE.search(meta.get("license", "") or ""):
        return False
    if not meta.get("credit") or not meta.get("source"):
        return False
    if (meta.get("width") or 0) < 900 or (meta.get("height") or 0) <= 0 or meta["width"] <= meta["height"]:
        return False
    title = meta.get("matchedTitle") or ""
    return bool(title and identity_ok(vehicle, title) and not sibling_model_conflict(vehicle, title, fleet))


def manifest_photo_counts(manifest):
    hashes = set()
    entries = 0
    for _slug, _angle, rel, _meta in manifest_slot_records(manifest):
        path = ROOT / rel
        if path.is_file():
            entries += 1
            hashes.add(file_sha256(path))
    hashes.discard("")
    return entries, len(hashes)


def verified_slot_counts(manifest, fleet):
    by_slug = {v["slug"]: v for v in fleet}
    duplicate_slots = manifest_duplicate_slots(manifest)
    valid = []
    for slug, angle, rel, meta in manifest_slot_records(manifest):
        vehicle = by_slug.get(slug)
        if vehicle and (slug, angle) not in duplicate_slots and verified_media_slot(vehicle, meta, rel, fleet):
            valid.append(file_sha256(ROOT / rel))
    return len(valid), len({digest for digest in valid if digest})


def alternate_target_count(total, vehicle_index, fleet_size):
    if total <= 0 or fleet_size <= 0 or vehicle_index < 0:
        return 0
    base, remainder = divmod(total, fleet_size)
    return base + (1 if vehicle_index < remainder else 0)


def configured_image_providers():
    providers = []
    if os.environ.get("MEDIA_CONTACT_EMAIL", "").strip():
        providers.append("commons")
    if OPENVERSE_CLIENT_ID and OPENVERSE_CLIENT_SECRET:
        providers.append("openverse")
    if PIXABAY_API_KEY:
        providers.append("pixabay")
    return providers


def main():
    global USER_AGENT, WIKIMEDIA_DEFERRED
    ap = argparse.ArgumentParser()
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--flagships-only", action="store_true")
    ap.add_argument("--region", default="")
    ap.add_argument("--slug", default="")
    ap.add_argument("--limit", type=int, default=0)
    ap.add_argument("--offset", type=int, default=0, help="start at this item after other selectors are applied")
    ap.add_argument("--refresh", action="store_true", help="refetch requested slots; keep other verified angles")
    ap.add_argument("--resume", action="store_true", help="fill missing slots and preserve verified media (default)")
    ap.add_argument("--angles", default="", help="comma-separated extra angles; defaults to all seven")
    ap.add_argument("--alternate-count", type=int, default=0,
                    help="target this many unique alternate photos after base angles are complete")
    args = ap.parse_args()

    contact = os.environ.get("MEDIA_CONTACT_EMAIL", "")
    USER_AGENT = f"ProjectCarYardMediaPipeline ({contact})" if contact else "ProjectCarYardMediaPipeline (contact via MEDIA_CONTACT_EMAIL)"
    if not contact:
        print("Commons search disabled: set MEDIA_CONTACT_EMAIL to enable Wikimedia requests.", flush=True)

    global OPENVERSE_CLIENT_ID, OPENVERSE_CLIENT_SECRET, PIXABAY_API_KEY
    OPENVERSE_CLIENT_ID = os.environ.get("OPENVERSE_CLIENT_ID", "").strip()
    OPENVERSE_CLIENT_SECRET = os.environ.get("OPENVERSE_CLIENT_SECRET", "").strip()
    PIXABAY_API_KEY = os.environ.get("PIXABAY_API_KEY", "").strip()
    if OPENVERSE_CLIENT_ID and OPENVERSE_CLIENT_SECRET:
        print("Openverse credentials configured: fallback enabled.", flush=True)
    else:
        print("Openverse credentials not set: fallback disabled.", flush=True)
    print("Pixabay fallback enabled." if PIXABAY_API_KEY else "Pixabay key not set - Pixabay fallback disabled.", flush=True)

    args_global.dry_run = bool(args.dry_run)
    if args.angles.strip():
        angle_list = [a.strip() for a in args.angles.split(",") if a.strip()]
        if "all" in angle_list:
            angle_list = CANONICAL_ANGLES[:]
    else:
        angle_list = CANONICAL_ANGLES[:]
    unknown = [a for a in angle_list if a not in ANGLE_QUERY_MODIFIERS]
    if unknown:
        print(f"warning: unknown angles ignored: {', '.join(unknown)}. Valid: {', '.join(ANGLE_QUERY_MODIFIERS)}", flush=True)
    angles_to_fetch = list(dict.fromkeys(a for a in angle_list if a in ANGLE_QUERY_MODIFIERS))

    providers = configured_image_providers()
    if not providers:
        print("No image providers configured; no network requests made.", flush=True)
        return

    WIKIMEDIA_DEFERRED = False
    vehicles = fetch_vehicles(args)
    fleet = load_fleet()
    manifest = load_manifest()
    audit = {}
    if AUDIT_PATH.exists():
        try:
            audit = json.loads(AUDIT_PATH.read_text())
        except Exception:
            audit = {}

    duplicate_slots = manifest_duplicate_slots(manifest)
    excluded_sources, excluded_hashes = manifest_exclusions(manifest)
    print(f"Vehicles to process: {len(vehicles)} (dry_run={args.dry_run})", flush=True)
    print(f"Angle slots requested: {', '.join(angles_to_fetch) if angles_to_fetch else 'none'}", flush=True)
    if duplicate_slots:
        print(f"Existing duplicate media slots flagged for replacement: {len(duplicate_slots)}", flush=True)

    hero_added = angle_added = alternate_added = skipped = already = 0
    changed = False
    audit_changed = False
    deferred = None
    for i, vehicle in enumerate(vehicles, 1):
        slug = vehicle["slug"]
        existing = manifest["vehicles"].get(slug) or {}
        existing_angles = dict(existing.get("angles") or {})
        hero_ok = (
            (slug, "hero") not in duplicate_slots
            and verified_media_slot(vehicle, existing, existing.get("heroImage"), fleet)
        )
        try:
            current = existing
            if args.refresh or not hero_ok:
                best, tried = find_photo(
                    vehicle, dry_run=args.dry_run, fleet=fleet, exclude_sources=excluded_sources
                )
                if not best or best[0] < 45:
                    skipped += 1
                    audit[slug] = {"status": "hero-no-match", "bestScore": best[0] if best else None,
                                   "queries": tried, "title": (best[1]["page"].get("title") if best else None)}
                    audit_changed = True
                    print(f"[{i}/{len(vehicles)}] {slug}: hero NO MATCH (best={best[0] if best else 'none'})", flush=True)
                else:
                    score, cand, _why = best
                    page, info = cand["page"], cand["info"]
                    lic = license_of(info)
                    source = info.get("descriptionurl") or info.get("url")
                    if not source or not COMMERCIAL_RE.search(lic or ""):
                        skipped += 1
                        print(f"[{i}/{len(vehicles)}] {slug}: hero rejected: missing source or commercial license", flush=True)
                    else:
                        rel = f"media/cars/{slug}/hero.jpg"
                        if args.dry_run:
                            normalized = None
                        else:
                            try:
                                data, _ = http_get_bytes(info.get("thumburl") or info.get("url"))
                            except RateLimitDeferred as err:
                                provider = "Pixabay image download" if "pixabay.com" in source else "photo image download"
                                raise RateLimitDeferred(err.status, err.retry_after, provider) from err
                            except Exception as e:
                                skipped += 1
                                print(f"[{i}/{len(vehicles)}] {slug}: hero download failed: {e}", flush=True)
                                data = None
                            normalized = normalized_jpeg_bytes(data) if data else None
                            if normalized is None:
                                if data:
                                    skipped += 1
                                    print(f"[{i}/{len(vehicles)}] {slug}: hero rejected: resolution or landscape crop", flush=True)
                                normalized = False
                        if normalized is not False:
                            digest = hashlib.sha256(normalized).hexdigest() if normalized is not None else ""
                            if digest and digest in excluded_hashes:
                                skipped += 1
                                print(f"[{i}/{len(vehicles)}] {slug}: hero rejected: duplicate image", flush=True)
                            else:
                                current = dict(existing)
                                current.update({
                                    "heroImage": rel, "thumbImage": rel,
                                    "angles": existing_angles, "videos": existing.get("videos") or {},
                                    "model3dUrl": existing.get("model3dUrl"),
                                    "license": lic, "credit": credit_of(info, page), "source": source,
                                    "provider": "commons", "matchScore": score,
                                    "matchedTitle": page.get("title"),
                                    "width": info.get("width"), "height": info.get("height"),
                                })
                                manifest["vehicles"][slug] = current
                                hero_added += 1
                                excluded_sources.add(source_key(source))
                                if digest:
                                    dest = ROOT / rel
                                    dest.parent.mkdir(parents=True, exist_ok=True)
                                    dest.write_bytes(normalized)
                                    excluded_hashes.add(digest)
                                    duplicate_slots.discard((slug, "hero"))
                                    save_manifest(manifest)
                                    changed = True
                                print(f"[{i}/{len(vehicles)}] {slug}: hero OK score={score} {page.get('title')} [{lic}]", flush=True)

            current = manifest["vehicles"].get(slug, current)
            current_angles = dict(current.get("angles") or {})
            for angle in angles_to_fetch:
                prior = current_angles.get(angle) or {}
                prior_rel = prior.get("src") if isinstance(prior, dict) else None
                valid = (
                    (slug, angle) not in duplicate_slots
                    and verified_media_slot(vehicle, prior, prior_rel, fleet)
                    and not args.refresh
                )
                if valid:
                    already += 1
                    continue
                entry = fetch_angle(
                    vehicle, angle, current.get("matchScore", 0), dry_run=args.dry_run,
                    fleet=fleet, exclude_sources=excluded_sources, exclude_hashes=excluded_hashes,
                )
                if not entry:
                    skipped += 1
                    continue
                if not args.dry_run:
                    current_angles[angle] = entry
                    current["angles"] = current_angles
                    manifest["vehicles"][slug] = current
                    save_manifest(manifest)
                    duplicate_slots.discard((slug, angle))
                    excluded_sources.add(source_key(entry.get("source")))
                    digest = file_sha256(ROOT / entry["src"])
                    if digest:
                        excluded_hashes.add(digest)
                    changed = True
                angle_added += 1
                print(f"    angle {angle}: OK score={entry['matchScore']} {entry['matchedTitle']} [{entry['license']}]", flush=True)

            current = manifest["vehicles"].get(slug, current)
            current_angles = dict(current.get("angles") or {})
            current_hero_ok = (
                (slug, "hero") not in duplicate_slots
                and verified_media_slot(vehicle, current, current.get("heroImage"), fleet)
            )
            base_complete = current_hero_ok and all(
                (slug, angle) not in duplicate_slots
                and verified_media_slot(vehicle, current_angles.get(angle) or {},
                                        (current_angles.get(angle) or {}).get("src"), fleet)
                for angle in CANONICAL_ANGLES
            )
            vehicle_index = next((index for index, item in enumerate(fleet) if item["slug"] == slug), -1)
            alternate_target = alternate_target_count(args.alternate_count, vehicle_index, len(fleet))
            if base_complete and alternate_target:
                for ordinal in range(1, alternate_target + 1):
                    alt_slot = f"alternate_{ordinal:03d}"
                    prior = current_angles.get(alt_slot) or {}
                    prior_rel = prior.get("src") if isinstance(prior, dict) else None
                    alt_valid = (
                        (slug, alt_slot) not in duplicate_slots
                        and verified_media_slot(vehicle, prior, prior_rel, fleet)
                        and not args.refresh
                    )
                    if alt_valid:
                        continue
                    view = CANONICAL_ANGLES[(ordinal - 1) % len(CANONICAL_ANGLES)]
                    entry = fetch_angle(
                        vehicle, view, current.get("matchScore", 0), dry_run=args.dry_run,
                        fleet=fleet, exclude_sources=excluded_sources, exclude_hashes=excluded_hashes,
                        slot_name=alt_slot,
                    )
                    if not entry:
                        skipped += 1
                        continue
                    if not args.dry_run:
                        current_angles[alt_slot] = entry
                        current["angles"] = current_angles
                        manifest["vehicles"][slug] = current
                        save_manifest(manifest)
                        duplicate_slots.discard((slug, alt_slot))
                        excluded_sources.add(source_key(entry.get("source")))
                        digest = file_sha256(ROOT / entry["src"])
                        if digest:
                            excluded_hashes.add(digest)
                        changed = True
                    alternate_added += 1
                    print(f"    alternate {alt_slot} ({view}): OK score={entry['matchScore']} {entry['matchedTitle']} [{entry['license']}]", flush=True)

            audit[slug] = {
                "status": "processed", "heroVerified": current_hero_ok,
                "anglesAdded": sum(1 for _angle in angles_to_fetch if _angle in current_angles and _angle not in (existing.get("angles") or {})),
                "alternateTarget": alternate_target,
                "duplicateSlotsFlagged": [slot for slot in ["hero", *angles_to_fetch] if (slug, slot) in duplicate_slots],
            }
            audit_changed = True
        except RateLimitDeferred as e:
            deferred = e
            print(f"HALTING WAVE: provider rate limit {e}; progress is checkpointed, rerun the same command later.", flush=True)
            break

    if not args.dry_run:
        if changed:
            save_manifest(manifest)
            regenerate_registry_js(manifest)
        if audit_changed:
            save_audit(audit)
    entries, unique = manifest_photo_counts(manifest)
    verified, verified_unique = verified_slot_counts(manifest, fleet)
    remaining_duplicates = len(manifest_duplicate_slots(manifest))
    print(
        f"Done: heroesAdded={hero_added} anglesAdded={angle_added} alternatesAdded={alternate_added} skipped={skipped} "
        f"alreadyVerifiedAngles={already} entries={entries} uniqueFiles={unique} "
        f"verifiedSlots={verified} verifiedUnique={verified_unique} duplicateSlots={remaining_duplicates}",
        flush=True,
    )


if __name__ == "__main__":
    main()
