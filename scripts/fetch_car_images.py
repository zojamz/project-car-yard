#!/usr/bin/env python3
"""Fetch verified, model-matched car photos from Wikimedia Commons.

Matching rules (see MEDIA_PIPELINE.md):
- Commons first; Openverse only as a fallback and only when not throttled.
- A photo is accepted only when the file title matches the vehicle's make
  and model tokens, contains no diagram/toy/scale-model markers, is a
  landscape raster >= 900px wide, and carries a commercial-use license.
- Year in the title is scored: exact year bonus, far-off years penalised.
- Every accepted asset is recorded with license, credit and source page.
- Progress is checkpointed into data/media-manifest.json after each
  vehicle, so a run can be resumed (--resume is the default behaviour:
  vehicles already in the manifest with a local file are skipped).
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

ROOT = Path(__file__).resolve().parent.parent
MANIFEST_PATH = ROOT / "data" / "media-manifest.json"
AUDIT_PATH = ROOT / "data" / "media-audit.json"
REGISTRY_JS = ROOT / "src/lib/media-manifest.js"
MEDIA_DIR = ROOT / "media" / "cars"
CACHE_DIR = ROOT / "data" / "media-cache"
USER_AGENT = None  # set from MEDIA_CONTACT_EMAIL when available
OPENVERSE_CLIENT_ID = None   # set from OPENVERSE_CLIENT_ID env
OPENVERSE_CLIENT_SECRET = None  # set from OPENVERSE_CLIENT_SECRET env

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
                   "brochure", "poster", "advertisement", "render", "cgi", "interior",
                   "singer", "zangeres", "concert", "sculpture", "statue"]
COMMERCIAL_RE = re.compile(r"(cc0|public domain|cc by\b|cc by-sa|cc-by|pdm|gfdl)", re.I)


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
    delays = [0, 8, 25, 60]
    last_err = None
    for delay in delays:
        if delay:
            time.sleep(delay)
        try:
            req = urllib.request.Request(url, headers=headers or {"User-Agent": USER_AGENT or "ProjectCarYardMediaPipeline"})
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                return json.loads(resp.read().decode("utf-8", "replace"))
        except urllib.error.HTTPError as err:
            last_err = err
            if err.code not in (429, 503):
                raise
    raise last_err


def http_get_bytes(url: str, timeout=60):
    delays = [0, 8, 25]
    last_err = None
    for delay in delays:
        if delay:
            time.sleep(delay)
        try:
            req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT or "ProjectCarYardMediaPipeline"})
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                return resp.read(), resp.headers.get_content_type()
        except urllib.error.HTTPError as err:
            last_err = err
            if err.code not in (429, 503):
                raise
    raise last_err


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
        raise RuntimeError(f"API error: {body['error']}")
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
    params = {
        "action": "query", "format": "json", "generator": "search",
        "gsrsearch": (f"filetype:bitmap {query}" if with_filetype else query), "gsrnamespace": "6", "gsrlimit": "12",
        "prop": "imageinfo", "iiprop": "url|size|mime|extmetadata", "iiurlwidth": "1280",
    }
    url = "https://commons.wikimedia.org/w/api.php?" + urllib.parse.urlencode(params)
    data = cached_json("commons-" + query, url,
                       headers={"User-Agent": USER_AGENT or "ProjectCarYardMediaPipeline"})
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
            # keep variant letters after the head nameplate (UNI-K, Spec R, Model X)
            prev = raw[idx - 1] if idx > 0 else ""
            if idx == 0 or prev in DESCRIPTOR_TOKENS or len(prev) < 2:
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


def score_candidate(vehicle, cand):
    page, info = cand["page"], cand["info"]
    title = page.get("title", "")
    low = title.lower()
    if any(m in low for m in EXCLUDE_MARKERS):
        return -100, "excluded marker"
    mime = info.get("mime", "")
    if mime not in ("image/jpeg", "image/png"):
        return -100, f"non-photo mime {mime}"
    w, h = info.get("width", 0), info.get("height", 0)
    if w < 900 or w <= h:
        return -100, f"size {w}x{h}"

    if not identity_ok(vehicle, title):
        return -100, "identity gate"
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


def normalize_to_jpeg(data: bytes, dest: Path):
    """Ensure dest is a <=1280w JPEG. Commons thumbs already are; anything
    else (PNG/WebP from fallback sources) is converted with Pillow."""
    dest.parent.mkdir(parents=True, exist_ok=True)
    try:
        from PIL import Image
        img = Image.open(io.BytesIO(data))
        img.load()
        if img.width < 900 or img.width <= img.height:
            return False
        if img.mode != "RGB":
            img = img.convert("RGB")
        if img.width > 1280:
            img = img.resize((1280, round(img.height * 1280 / img.width)), Image.LANCZOS)
        img.save(dest, "JPEG", quality=82, optimize=True)
        return True
    except Exception as e:
        print(f"    image processing failed: {e}", flush=True)
        return False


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
            raise RuntimeError(f"API error: HTTP {err.code}")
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


def find_photo_pass2(vehicle):
    best = None
    sources = []
    try:
        sources += wiki_article_candidates(vehicle)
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
        except Exception:
            pass
        time.sleep(0.12)
    for cand in sources:
        s, why = score_candidate(vehicle, cand)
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


def find_photo(vehicle, dry_run=False):
    best = None  # (score, cand, info)
    tried = []
    for qi, (q, with_ft) in enumerate(queries_for(vehicle)):
        tried.append(q)
        try:
            cands = commons_candidates(q, with_filetype=with_ft)
        except Exception as e:
            print(f"    commons query failed ({q}): {e}", flush=True)
            continue
        for cand in cands:
            s, why = score_candidate(vehicle, cand)
            if s > 0 and (best is None or s > best[0]):
                best = (s, cand, why)
        # Early accept: strong exact match with year agreement.
        if best and best[0] >= 95:
            break
        time.sleep(0.12)
    if not best or best[0] < 45:
        # Second pass: Wikipedia article images + intitle search.
        try:
            best2 = find_photo_pass2(vehicle)
            if best2 and (best is None or best2[0] > best[0]):
                best = best2
                tried.append("(pass2: wikipedia/intitle)")
        except Exception as e:
            print(f"    pass2 failed: {e}", flush=True)
    if not best or best[0] < 45:
        # Third pass: Openverse image search fallback.
        try:
            make, model = vehicle["make"], clean_model(vehicle["model"])
            year = vehicle.get("year")
            ov_queries = []
            if year:
                ov_queries.append(f"{make} {model} {year}")
            ov_queries.append(f"{make} {model}")
            for q in ov_queries:
                tried.append(f"(openverse: {q})")
                for cand in openverse_candidates(q):
                    s, why = score_candidate(vehicle, cand)
                    if s > 0 and (best is None or s > best[0]):
                        best = (s, cand, why)
                time.sleep(0.2)
        except Exception as e:
            print(f"    openverse fallback failed: {e}", flush=True)
    return best, tried


def fetch_angle(vehicle, angle, hero_score, dry_run=False):
    """Fetch one extra angle view for `vehicle`. Reuses Commons but adds an
    angle-specific query modifier so the same model is targeted from a
    different viewpoint. Returns a manifest-style angle entry or None."""
    mod = ANGLE_QUERY_MODIFIERS.get(angle, angle.replace("_", " "))
    make, model = vehicle["make"], clean_model(vehicle["model"])
    year = vehicle.get("year")
    core_toks = [t for t in tokens(model) if len(t) >= 2 and t not in DESCRIPTOR_TOKENS and t not in EXT_DESCRIPTOR_TOKENS]
    if not core_toks:
        core_toks = [t for t in tokens(model) if t not in DESCRIPTOR_TOKENS] or tokens(model)
    core = " ".join(core_toks[:3])
    queries = []
    if year:
        queries.append(f"{make} {core} {year} {mod}")
    queries.append(f"{make} {core} {mod}")
    queries.append(f"{make} {model} {mod}")
    # de-dupe preserving order
    seen, out = set(), []
    for q in queries:
        if q not in seen:
            seen.add(q); out.append(q)

    best = None; tried = []
    for q in out:
        tried.append(q)
        try:
            cands = commons_candidates(q, with_filetype=True)
        except Exception as e:
            print(f"    commons angle query failed ({angle} {q}): {e}", flush=True)
            continue
        for cand in cands:
            # Angle views still must pass the identity gate (same vehicle).
            s, why = score_candidate(vehicle, cand)
            if s > 0 and (best is None or s > best[0]):
                best = (s, cand, why)
        time.sleep(0.12)

    # Openverse fallback for angles when Commons is rate-limited.
    if not best or best[0] < 40:
        try:
            make, model = vehicle["make"], clean_model(vehicle["model"])
            year = vehicle.get("year")
            mod = ANGLE_QUERY_MODIFIERS.get(angle, angle.replace("_", " "))
            ov_queries = []
            if year:
                ov_queries.append(f"{make} {model} {year} {mod}")
            ov_queries.append(f"{make} {model} {mod}")
            for q in ov_queries:
                tried.append(f"(openverse angle: {angle} {q})")
                for cand in openverse_candidates(q):
                    s, why = score_candidate(vehicle, cand)
                    if s > 0 and (best is None or s > best[0]):
                        best = (s, cand, why)
                time.sleep(0.2)
        except Exception as e:
            print(f"    openverse angle fallback failed ({angle}): {e}", flush=True)

    if not best or best[0] < 40:
        return None
    score, cand, why = best
    page, info = cand["page"], cand["info"]
    lic = license_of(info)
    if not COMMERCIAL_RE.search(lic or ""):
        return None
    credit = credit_of(info, page)
    source = info.get("descriptionurl") or info.get("url")
    thumb_url = info.get("thumburl") or info.get("url")
    rel = f"media/cars/{vehicle['slug']}/{angle}.jpg"
    dest = ROOT / rel
    if not args_global.dry_run:
        try:
            data, _ = http_get_bytes(thumb_url)
        except Exception as e:
            print(f"    angle {angle}: download failed {e}", flush=True)
            return None
        if not normalize_to_jpeg(data, dest):
            print(f"    angle {angle}: image rejected after download", flush=True)
            return None
    return {
        "src": rel, "license": lic, "credit": credit, "source": source,
        "matchScore": score, "matchedTitle": page.get("title"),
        "width": info.get("width"), "height": info.get("height"),
    }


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
    if args.limit:
        vehicles = vehicles[: args.limit]
    return vehicles


def main():
    global USER_AGENT
    ap = argparse.ArgumentParser()
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--flagships-only", action="store_true")
    ap.add_argument("--region", default="")
    ap.add_argument("--slug", default="")
    ap.add_argument("--limit", type=int, default=0)
    ap.add_argument("--refresh", action="store_true", help="refetch even if already in manifest")
    ap.add_argument("--resume", action="store_true", help="skip vehicles already in manifest (default)")
    ap.add_argument("--angles", default="", help="comma-separated extra angles to fetch, e.g. front,rear,engine,trunk,dashboard")
    args = ap.parse_args()

    contact = os.environ.get("MEDIA_CONTACT_EMAIL", "")
    USER_AGENT = f"ProjectCarYardMediaPipeline ({contact})" if contact else "ProjectCarYardMediaPipeline (contact via MEDIA_CONTACT_EMAIL)"
    if not contact:
        print("warning: MEDIA_CONTACT_EMAIL not set — Commons requests still run but Wikimedia prefers a contact in the User-Agent.", flush=True)

    global OPENVERSE_CLIENT_ID, OPENVERSE_CLIENT_SECRET
    OPENVERSE_CLIENT_ID = os.environ.get("OPENVERSE_CLIENT_ID", "").strip()
    OPENVERSE_CLIENT_SECRET = os.environ.get("OPENVERSE_CLIENT_SECRET", "").strip()
    if OPENVERSE_CLIENT_ID and OPENVERSE_CLIENT_SECRET:
        print("Openverse credentials configured — Openverse fallback enabled.", flush=True)
    else:
        print("Openverse credentials not set — Openverse fallback disabled.", flush=True)

    args_global.dry_run = bool(args.dry_run)
    angle_list = [a.strip() for a in args.angles.split(",") if a.strip()]
    unknown = [a for a in angle_list if a not in ANGLE_QUERY_MODIFIERS]
    if unknown:
        print(f"warning: unknown angles ignored: {', '.join(unknown)}. Valid: {', '.join(ANGLE_QUERY_MODIFIERS)}", flush=True)
    angles_to_fetch = [a for a in angle_list if a in ANGLE_QUERY_MODIFIERS]

    vehicles = fetch_vehicles(args)
    manifest = load_manifest()
    audit = {}
    if AUDIT_PATH.exists():
        try:
            audit = json.loads(AUDIT_PATH.read_text())
        except Exception:
            audit = {}

    print(f"Vehicles to process: {len(vehicles)} (dry_run={args.dry_run})", flush=True)
    accepted = skipped = already = 0
    for i, v in enumerate(vehicles, 1):
        slug = v["slug"]
        existing = manifest["vehicles"].get(slug)
        if existing and existing.get("heroImage") and not args.refresh:
            local = ROOT / existing["heroImage"]
            if local.exists():
                already += 1
                continue
        best, tried = find_photo(v, dry_run=args.dry_run)
        if not best or best[0] < 45:
            skipped += 1
            audit[slug] = {"status": "no-match", "bestScore": best[0] if best else None,
                           "queries": tried, "title": (best[1]["page"].get("title") if best else None)}
            print(f"[{i}/{len(vehicles)}] {slug}: NO MATCH (best={best[0] if best else 'none'})", flush=True)
            continue
        score, cand, why = best
        page, info = cand["page"], cand["info"]
        lic = license_of(info)
        if not COMMERCIAL_RE.search(lic or ""):
            skipped += 1
            audit[slug] = {"status": "license-rejected", "license": lic, "score": score, "title": page.get("title")}
            print(f"[{i}/{len(vehicles)}] {slug}: license rejected ({lic})", flush=True)
            continue
        credit = credit_of(info, page)
        source = info.get("descriptionurl") or info.get("url")
        thumb_url = info.get("thumburl") or info.get("url")
        rel = f"media/cars/{slug}/hero.jpg"
        dest = ROOT / rel
        if not args.dry_run:
            try:
                data, _ = http_get_bytes(thumb_url)
            except Exception as e:
                print(f"[{i}/{len(vehicles)}] {slug}: download failed {e}", flush=True)
                skipped += 1
                continue
            if not normalize_to_jpeg(data, dest):
                skipped += 1
                audit[slug] = {"status": "image-rejected", "score": score, "title": page.get("title")}
                print(f"[{i}/{len(vehicles)}] {slug}: image rejected after download", flush=True)
                continue
        manifest["vehicles"][slug] = {
            "heroImage": rel, "thumbImage": rel, "angles": {}, "videos": {},
            "model3dUrl": None, "license": lic, "credit": credit, "source": source,
            "provider": "commons", "matchScore": score, "matchedTitle": page.get("title"),
            "width": info.get("width"), "height": info.get("height"),
        }
        # Fetch extra angle views for this vehicle.
        angle_entries = {}
        if angles_to_fetch and not args.dry_run:
            for angle in angles_to_fetch:
                entry = fetch_angle(v, angle, score)
                if entry:
                    angle_entries[angle] = entry
                    print(f"    angle {angle}: OK score={entry['matchScore']} {entry['matchedTitle']}", flush=True)
        manifest["vehicles"][slug]["angles"] = angle_entries
        audit[slug] = {"status": "accepted", "score": score, "title": page.get("title"),
                       "license": lic, "credit": credit, "source": source, "queries": tried}
        accepted += 1
        print(f"[{i}/{len(vehicles)}] {slug}: OK score={score} {page.get('title')} [{lic}]", flush=True)
        if not args.dry_run:
            save_manifest(manifest)
            save_audit(audit)

    if not args.dry_run:
        save_manifest(manifest)
        save_audit(audit)
        regenerate_registry_js(manifest)
    have = sum(1 for e in manifest["vehicles"].values() if e.get("heroImage"))
    print(f"Done: accepted={accepted} skipped={skipped} already={already} totalWithPhoto={have}/{len(load_fleet())}", flush=True)


if __name__ == "__main__":
    main()
