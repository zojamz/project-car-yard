#!/usr/bin/env python3
"""Fetch per-vehicle POV photos for the 7-POV inspection tour:
engine bay, boot space, passenger-side interior, driver & co-driver
interior (wide cockpit), straight front (emblem/headlights), back
(logo/taillights) and side profile. Items without a verifiable Commons
photo fall back to procedural canvas scenes in the tour.

Identity discipline (never wrong-model/generic/sibling):
- same identity + commercial-license gates as the hero fetcher
- parenthesised generation/chassis tokens (e.g. 911 Carrera (992),
  M5 (E39), RS6 Avant (C8)) are hard requirements: the Commons title
  must contain the generation token itself; the token is also searched
  for explicitly (plain, unparenthesised query form)
- sibling body variants (Speedster study, Cabrio, Cross Turismo...)
  that are not in the model name are rejected
- exterior ranking reuses the hero scorer (phrase/year aware)
- the same Commons file is never used twice for one vehicle

Checkpointed after every vehicle (manifest + registry JS), resumable:
slots already present in the manifest are skipped. Search queries
escalate lazily (stop as soon as the slots are filled) to keep the
Commons request count low.
"""
import argparse
import importlib.util
from concurrent.futures import ThreadPoolExecutor, as_completed
import json
import re
import time
from pathlib import Path

spec = importlib.util.spec_from_file_location(
    "fc", Path(__file__).resolve().parent / "fetch_car_images.py")
fc = importlib.util.module_from_spec(spec)
spec.loader.exec_module(fc)

INTERIOR_TOKENS = {"interior", "cockpit", "dashboard", "cabin", "steering"}
COCKPIT_TOKENS = {"cockpit", "dashboard", "windshield", "front", "dash"}
ANGLE_TOKENS = {"extSide": {"side"}, "extRear": {"rear"}, "extFront": {"front"}}
DETAIL_TOKENS = {"engineBay": {"engine", "bonnet"},
                 "bootSpace": {"boot", "trunk", "cargo", "luggage"}}
POV_FILES = {
    "engineBay": "engine-bay.jpg",
    "bootSpace": "boot-space.jpg",
    "interiorPassenger": "interior-passenger.jpg",
    "interiorCabin": "interior-cabin.jpg",
    "extFront": "ext-front.jpg",
    "extRear": "ext-rear.jpg",
    "extSide": "ext-side.jpg",
}
VARIANT_TOKENS = {"speedster", "targa", "cabrio", "cabriolet", "convertible",
                  "roadster", "spyder", "spider", "concept", "prototype",
                  "studie", "turismo"}


def gen_tokens(vehicle):
    """Parenthesised generation/chassis tokens of the model, in order:
    3-digit generations ('992') and chassis codes ('g80', 'w223', 'c8',
    'mk8', 's650'). Pure years ('2022+') and descriptive parentheticals
    are not generations and are ignored."""
    out = []
    for paren in re.findall(r"\(([^)]*)\)", vehicle["model"]):
        for tok in fc.tokens(paren):
            if tok.isdigit():
                if len(tok) == 3 and tok not in out:
                    out.append(tok)
            elif re.fullmatch(r"[a-z]{1,3}\d{1,3}", tok) and tok not in out:
                out.append(tok)
    return out


def generation_conflict(vehicle, title):
    """Reject POV photos of a different generation. Title years are
    unreliable generation signals (a heavily pre-release or late
    registration year proves nothing), so for generation-coded
    vehicles (911 Carrera (992), M5 (E39)...) the Commons title must
    itself carry the generation/chassis token. No token, no photo --
    the slot falls back to the canvas scene instead."""
    gens = set(gen_tokens(vehicle))
    if not gens:
        return False
    return not (set(fc.tokens(title)) & gens)


def variant_conflict(vehicle, title):
    """Reject sibling body variants (Speedster study, Cabrio, Cross
    Turismo...) that are not part of this vehicle's model name."""
    model_toks = set(fc.tokens(fc.clean_model(vehicle["model"])))
    return bool((set(fc.tokens(title)) & VARIANT_TOKENS) - model_toks)


def pov_score(vehicle, cand, kind):
    page, info = cand["page"], cand["info"]
    title = page.get("title", "")
    low = title.lower()
    if any(m in low for m in fc.EXCLUDE_MARKERS if m != "interior"):
        return -100
    mime = info.get("mime", "")
    if mime not in ("image/jpeg", "image/png"):
        return -100
    w, h = info.get("width", 0), info.get("height", 0)
    if w < 900 or w <= h:
        return -100
    if not fc.COMMERCIAL_RE.search(fc.license_of(info)):
        return -100
    if not fc.identity_ok(vehicle, title):
        return -100
    if generation_conflict(vehicle, title):
        return -100
    if variant_conflict(vehicle, title):
        return -100
    tt = set(fc.tokens(title))
    gens = set(gen_tokens(vehicle))
    if kind in ("interior", "engineBay", "bootSpace"):
        req = INTERIOR_TOKENS if kind == "interior" else DETAIL_TOKENS[kind]
        if not (tt & req):
            return -100
        if kind == "interior" and "interior" in low and ("diagram" in low or "plan" in tt):
            return -100
        score = 30 + min(10, w // 400) + 3
        model_low = fc.clean_model(vehicle["model"]).lower()
        if model_low in low:
            score += 40
        squashed = re.sub(r"[^a-z0-9]", "", low)
        best_ratio = 0.0
        for alt_toks, _req in fc.model_alternatives(vehicle):
            if alt_toks:
                best_ratio = max(best_ratio, sum(1 for t in alt_toks if t in tt) / len(alt_toks))
                if " ".join(alt_toks) in low or "".join(alt_toks) in squashed:
                    score += 15
        score += round(30 * best_ratio)
        if vehicle["make"].lower() in low:
            score += 15
        if gens & tt:
            score += 35
        vy = vehicle.get("year") or 0
        years = [int(y) for y in re.findall(r"\b(19\d{2}|20\d{2})\b", title)]
        if vy and years:
            if vy in years:
                score += 15
            elif min(abs(vy - y) for y in years) <= 2:
                score += 6
        score += 10 * len(tt & {"interior", "cockpit"})
        score += 8 * len(tt & req)
        return score
    # exterior slots: reuse the hero scorer (phrase + year aware), then
    # apply the slot-specific token requirement
    if kind == "extFront" and "rear" in tt:
        return -100
    if not (tt & ANGLE_TOKENS[kind]):
        return -100
    s, _why = fc.score_candidate(vehicle, cand)
    if s <= 0:
        return -100
    if gens & tt:
        s += 25
    return s


def core_tokens(vehicle):
    toks = [t for t in fc.tokens(fc.clean_model(vehicle["model"]))
            if len(t) >= 2 and t not in fc.DESCRIPTOR_TOKENS
            and t not in fc.EXT_DESCRIPTOR_TOKENS]
    if not toks:
        toks = [t for t in fc.tokens(fc.clean_model(vehicle["model"]))
                if t not in fc.DESCRIPTOR_TOKENS]
    return " ".join(toks[:3])


def queries_for_kind(vehicle, kind):
    make, core = vehicle["make"], core_tokens(vehicle)
    gens = gen_tokens(vehicle)
    base = f"{make} {core}"
    qs = []
    if kind == "interior":
        if gens:
            qs += [f"{base} {gens[0]} interior"]
        qs += [f"{base} interior", f"{base} passenger interior",
               f"{base} cockpit", f"{base} dashboard"]
    elif kind == "engineBay":
        if gens:
            qs += [f"{base} {gens[0]} engine"]
        qs += [f"{base} engine bay", f"{base} engine", f"{base} bonnet"]
    elif kind == "bootSpace":
        qs += [f"{base} boot", f"{base} trunk", f"{base} cargo", f"{base} luggage"]
    elif kind == "extSide":
        if gens:
            qs += [f"{base} {gens[0]} side"]
        qs += [f"{base} side view", f"{base} side"]
    elif kind == "extRear":
        if gens:
            qs += [f"{base} {gens[0]} rear"]
        qs += [f"{base} rear view", f"{base} rear"]
    elif kind == "extFront":
        if gens:
            qs += [f"{base} {gens[0]} front"]
        qs += [f"{base} front view", f"{base} front"]
    out = []
    for q in qs:
        if q not in out:
            out.append(q)
    return out


def fetch_query(query):
    """One Commons search (40-deep pool, cached) with backoff on the
    intermittent cirrussearch-too-busy error body (HTTP 200 + error
    payload). The deeper pool replaces several escalating 12-deep
    queries per vehicle."""
    params = {
        "action": "query", "format": "json", "generator": "search",
        "gsrsearch": f"filetype:bitmap {query}", "gsrnamespace": "6", "gsrlimit": "40",
        "prop": "imageinfo", "iiprop": "url|size|mime|extmetadata", "iiurlwidth": "1280",
    }
    url = "https://commons.wikimedia.org/w/api.php?" + fc.urllib.parse.urlencode(params)
    for attempt in range(3):
        try:
            data = fc.cached_json("povpool-" + query, url,
                                  headers={"User-Agent": fc.USER_AGENT or "ProjectCarYardMediaPipeline"})
            time.sleep(0.3)
            pages = (data.get("query") or {}).get("pages") or {}
            out = []
            for page in pages.values():
                infos = page.get("imageinfo") or []
                if infos:
                    out.append({"page": page, "info": infos[0]})
            return out
        except Exception:
            if attempt < 2:
                time.sleep(2)
    return []


def candidates(vehicle, kind):
    """All candidates across the kind's queries (diagnostics / fallback)."""
    out, seen = [], set()
    for q in queries_for_kind(vehicle, kind):
        for c in fetch_query(q):
            title = c["page"].get("title", "")
            if title not in seen:
                seen.add(title)
                out.append(c)
    return out


def best_for(vehicle, kind, exclude_titles=()):
    """Best candidate for an exterior slot, escalating queries lazily."""
    for q in queries_for_kind(vehicle, kind):
        best = None
        for cand in fetch_query(q):
            if cand["page"].get("title", "") in exclude_titles:
                continue
            s = pov_score(vehicle, cand, kind)
            if s > 0 and (best is None or s > best[0]):
                best = (s, cand)
        if best:
            return best
    return None


def classify_interior_slot(vehicle, cand, povs):
    """Honest framing classification: a photo whose title says passenger
    goes to the passenger-side slot; cockpit/dashboard/front-seat titles
    go to the driver & co-driver (wide cabin) slot; other generic
    interior photos fill the wide cabin first, then passenger-side."""
    tt = set(fc.tokens(cand["page"].get("title", "")))
    if "passenger" in tt and "interiorPassenger" not in povs:
        return "interiorPassenger"
    if (tt & COCKPIT_TOKENS) and "interiorCabin" not in povs:
        return "interiorCabin"
    if "interiorCabin" not in povs:
        return "interiorCabin"
    if "interiorPassenger" not in povs:
        return "interiorPassenger"
    return None


def download_pov(vehicle, slot, scored):
    """Download + normalize one POV photo; return its manifest entry
    (or None). Writes only this vehicle's/slot's unique file, so it is
    safe to call from worker threads."""
    score, cand = scored
    page, info = cand["page"], cand["info"]
    try:
        raw, _ct = fc.http_get_bytes(info.get("thumburl") or info.get("url"))
    except Exception:
        return None
    dest = fc.MEDIA_DIR / vehicle["slug"] / POV_FILES[slot]
    if not fc.normalize_to_jpeg(raw, dest):
        return None
    return {
        "src": f"media/cars/{vehicle['slug']}/{POV_FILES[slot]}",
        "license": fc.license_of(info),
        "credit": fc.credit_of(info, page),
        "source": info.get("descriptionurl") or page.get("title", ""),
        "matchedTitle": page.get("title", ""),
        "matchScore": score,
    }


def fill_interior_slots(vehicle, existing_povs, used_titles):
    """Escalate interior queries until both interior slots (passenger
    side, driver & co-driver) are filled or the queries run out.
    Returns a dict of new slot entries; mutates used_titles only."""
    new = {}
    def merged():
        m = dict(existing_povs)
        m.update(new)
        return m
    pool_by_title = {}
    assigned = set()
    slots = ("interiorPassenger", "interiorCabin")
    for q in queries_for_kind(vehicle, "interior"):
        for cand in fetch_query(q):
            title = cand["page"].get("title", "")
            if title not in used_titles and title not in pool_by_title:
                pool_by_title[title] = cand
        pool = []
        for title, cand in pool_by_title.items():
            if title in assigned:
                continue
            s = pov_score(vehicle, cand, "interior")
            if s > 0:
                pool.append((s, cand))
        pool.sort(key=lambda sc: -sc[0])
        for s, cand in pool:
            slot = classify_interior_slot(vehicle, cand, merged())
            if not slot:
                continue
            entry = download_pov(vehicle, slot, (s, cand))
            if entry:
                new[slot] = entry
                assigned.add(entry["matchedTitle"])
                used_titles.add(entry["matchedTitle"])
        if all(k in merged() for k in slots):
            break
    return new


def process_vehicle(vehicle, existing_povs, hero_title, interiors_only):
    """Worker: fetch all missing POV slots for one vehicle.
    Returns (slug, new_entries). Touches no shared manifest state."""
    used_titles = {hero_title} | {
        p.get("matchedTitle") for p in existing_povs.values() if isinstance(p, dict)}
    new = {}
    if any(s not in existing_povs for s in ("interiorPassenger", "interiorCabin")):
        new.update(fill_interior_slots(vehicle, existing_povs, used_titles))
    if not interiors_only:
        missing = [s for s in ("extSide", "extRear", "extFront", "engineBay", "bootSpace")
                   if s not in existing_povs and s not in new]
        if missing:
            # one generic pool, classified across exterior + detail slots
            pool = fetch_query(f"{vehicle['make']} {core_tokens(vehicle)}")
            for slot in ("extRear", "extFront", "extSide", "engineBay", "bootSpace"):
                if slot not in missing:
                    continue
                best = None
                for cand in pool:
                    if cand["page"].get("title", "") in used_titles:
                        continue
                    s = pov_score(vehicle, cand, slot)
                    if s > 0 and (best is None or s > best[0]):
                        best = (s, cand)
                if best:
                    entry = download_pov(vehicle, slot, best)
                    if entry:
                        new[slot] = entry
                        used_titles.add(entry["matchedTitle"])
                        missing.remove(slot)
        for slot in ("extSide", "extRear", "extFront", "engineBay", "bootSpace"):
            if slot in existing_povs or slot in new:
                continue
            b = best_for(vehicle, slot, exclude_titles=used_titles)
            if b:
                entry = download_pov(vehicle, slot, b)
                if entry:
                    new[slot] = entry
                    used_titles.add(entry["matchedTitle"])
    return vehicle["slug"], new


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--limit", type=int, default=0)
    ap.add_argument("--slug", action="append", default=[])
    ap.add_argument("--interiors-only", action="store_true")
    ap.add_argument("--workers", type=int, default=3)
    args = ap.parse_args()

    fleet = fc.load_fleet()
    manifest = fc.load_manifest()
    targets = [v for v in fleet if v["slug"] in manifest["vehicles"]]
    if args.slug:
        targets = [v for v in targets if v["slug"] in args.slug]
    if args.limit:
        targets = targets[:args.limit]

    processed = with_new = 0
    with ThreadPoolExecutor(max_workers=max(1, args.workers)) as ex:
        futs = {}
        for v in targets:
            entry = manifest["vehicles"][v["slug"]]
            futs[ex.submit(process_vehicle, v, dict(entry.get("povs") or {}),
                           entry.get("matchedTitle"), args.interiors_only)] = v
        for fut in as_completed(futs):
            v = futs[fut]
            processed += 1
            try:
                slug, new = fut.result()
            except Exception as e:
                print(f"[{processed}/{len(targets)}] {v['slug']}: ERROR {e}", flush=True)
                continue
            if new:
                with_new += 1
                manifest["vehicles"][slug].setdefault("povs", {}).update(new)
                fc.save_manifest(manifest)
                fc.regenerate_registry_js(manifest)
                print(f"[{processed}/{len(targets)}] {slug}: +{','.join(new)}", flush=True)
    fc.save_manifest(manifest)
    fc.regenerate_registry_js(manifest)
    print(f"Done: processed={processed} withNewPovs={with_new} totalVehicles={len(manifest['vehicles'])}")


if __name__ == "__main__":
    main()
