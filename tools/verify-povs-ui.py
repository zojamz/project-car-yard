#!/usr/bin/env python3
"""Browser verification for the 7-POV inspection tour:
Engine, Boot space, Passenger side (interior), Interior · Driver &
co-driver, Front, Back, Side.
- exactly those 7 POV buttons, in that order
- the tour opens on Front (verified hero/front photo if present)
- an exterior slot with a verified POV photo in the manifest shows
  that photo + credit
- engine/boot/interior POVs show either a verified POV photo or the
  canvas painter, never a broken image
- no JS console errors
Run with the preview server up:  python3 tools/verify-povs-ui.py [base_url]
"""
import json
import os
import sys

from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:3100"
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.makedirs(os.path.join(ROOT, "screenshots"), exist_ok=True)

manifest = json.load(open(os.path.join(ROOT, "data", "media-manifest.json")))
probe_slug, probe_pov = None, None
for slug, entry in manifest["vehicles"].items():
    povs = entry.get("povs") or {}
    if "extRear" in povs:
        probe_slug, probe_pov = slug, povs["extRear"]
        break

result = {"errors": [], "probe_slug": probe_slug}
EXPECTED = ["engine", "boot", "int-passenger", "int-cabin",
            "ext-front", "ext-rear", "ext-side"]
EXPECTED_LABELS = ["Engine", "Boot space", "Passenger side",
                   "Interior · Driver & co-driver", "Front", "Back", "Side"]


def tour_state(page):
    return page.evaluate(
        """() => {
            const w = document.querySelector('[data-tour-photo]');
            const img = document.querySelector('[data-tour-photo-img]');
            const c = document.querySelector('[data-tour-canvas]');
            const credit = document.querySelector('[data-tour-credit]');
            return {
                photoShown: !!(w && !w.hidden),
                src: img ? img.getAttribute('src') : null,
                imgOk: !!(img && img.complete && img.naturalWidth > 0),
                canvasVisible: !!(c && c.offsetParent !== null),
                label: (document.querySelector('[data-tour-label]') || {}).textContent || '',
                credit: credit ? credit.textContent : '',
                buttons: Array.from(document.querySelectorAll('[data-tour-pov]'))
                    .map(b => b.getAttribute('data-tour-pov')),
                btnLabels: Array.from(document.querySelectorAll('[data-tour-pov]'))
                    .map(b => b.textContent.trim()),
                active: (document.querySelector('[data-tour-pov].is-active') || {})
                    .getAttribute('data-tour-pov'),
            };
        }"""
    )


with sync_playwright() as pw:
    browser = pw.chromium.launch()
    page = browser.new_page(viewport={"width": 1400, "height": 950})
    page.on("console", lambda m: result["errors"].append(m.text) if m.type == "error" else None)
    page.on("pageerror", lambda e: result["errors"].append(str(e)))

    page.goto(BASE + "/cars", wait_until="domcontentloaded", timeout=60000)
    page.wait_for_timeout(3500)

    target = probe_slug or "porsche-911-gt3-rs-992"
    page.evaluate(f"() => window.NyumbaCarsPage && window.NyumbaCarsPage.openVehicle('{target}')")
    page.wait_for_timeout(2500)
    st0 = tour_state(page)
    result["buttons"] = st0["buttons"]
    result["btnLabels"] = st0["btnLabels"]
    result["opensOn"] = st0["active"]
    result["buttons_ok"] = st0["buttons"] == EXPECTED and st0["btnLabels"] == EXPECTED_LABELS
    result["opens_on_front"] = st0["active"] == "ext-front"

    # Back: verified POV photo + credit when the manifest has one
    page.locator('[data-tour-pov="ext-rear"]').click()
    page.wait_for_timeout(1200)
    st = tour_state(page)
    result["back"] = st
    if probe_pov:
        result["back_photo_ok"] = bool(
            st["photoShown"] and st["imgOk"] and st["src"] == probe_pov.get("src")
            and probe_pov.get("credit", "") in st["credit"]
        )
    else:
        result["back_photo_ok"] = True  # nothing fetched yet; canvas fallback is valid

    # Engine, boot and interiors: photo or canvas, correct label, never broken
    result["slots"] = {}
    for pov in ("engine", "boot", "int-passenger", "int-cabin"):
        page.locator(f'[data-tour-pov="{pov}"]').click()
        page.wait_for_timeout(1000)
        result["slots"][pov] = tour_state(page)
    page.screenshot(path=os.path.join(ROOT, "screenshots", "pov-tour-verify.png"))
    browser.close()

slots_ok = all(
    (st["photoShown"] and st["imgOk"]) or st["canvasVisible"]
    for st in result["slots"].values()
)
ok = (
    result["buttons_ok"]
    and result["opens_on_front"]
    and result["back_photo_ok"]
    and slots_ok
    and result["slots"]["engine"]["label"].startswith("Engine")
    and result["slots"]["boot"]["label"].startswith("Boot space")
    and result["slots"]["int-passenger"]["label"].startswith("Passenger side")
    and "Driver & co-driver" in result["slots"]["int-cabin"]["label"]
    and not result["errors"]
)
print(json.dumps(result, indent=2))
print("POVS-UI:", "OK" if ok else "FAIL")
sys.exit(0 if ok else 1)
