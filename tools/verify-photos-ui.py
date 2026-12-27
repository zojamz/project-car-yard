#!/usr/bin/env python3
"""Browser verification: photos (not canvas) render matched per vehicle,
credits show, no broken images, no JS console errors. Run with the preview
server up:  python3 tools/verify-photos-ui.py [base_url]"""
import json
import os
import sys

from playwright.sync_api import sync_playwright

os.makedirs("screenshots", exist_ok=True)
BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:3100"
result = {"errors": []}


def broken_imgs(page, selector):
    return page.evaluate(
        """(sel) => Array.from(document.querySelectorAll(sel))
            .filter(i => i.complete && i.naturalWidth === 0)
            .map(i => i.getAttribute('src'))""",
        selector,
    )


with sync_playwright() as pw:
    browser = pw.chromium.launch()
    page = browser.new_page(viewport={"width": 1400, "height": 950})
    page.on("console", lambda m: result["errors"].append(m.text) if m.type == "error" else None)
    page.on("pageerror", lambda e: result["errors"].append(str(e)))

    # ---- Home ----
    page.goto(BASE + "/", wait_until="domcontentloaded", timeout=60000)
    page.wait_for_timeout(4000)
    result["home_hero_photo_visible"] = page.evaluate(
        """() => { const w = document.querySelector('[data-home-photo]');
            const img = document.querySelector('[data-home-image]');
            return !!(w && !w.hidden && img && img.complete && img.naturalWidth > 0); }"""
    )
    result["home_hero_img"] = page.evaluate(
        "() => (document.querySelector('[data-home-image]') || {}).getAttribute('src')"
    )
    result["featured_reel_photo_visible"] = page.evaluate(
        """() => { const w = document.querySelector('[data-featured-reel-photo]');
            const img = document.querySelector('[data-featured-reel-image]');
            return !!(w && !w.hidden && img && img.complete && img.naturalWidth > 0); }"""
    )
    result["home_arrival_photos"] = page.locator("#arrivalsTrack img.stage-photo").count()
    result["home_arrival_canvas_fallbacks"] = page.locator("#arrivalsTrack canvas[data-mini-scene]").count()
    result["home_inventory_photos"] = page.locator("#carsGrid img.stage-photo").count()
    result["home_broken"] = broken_imgs(page, "#arrivalsTrack img.stage-photo, #carsGrid img.stage-photo")
    page.screenshot(path="screenshots/home-hero.png")

    # ---- Fleet page ----
    page.goto(BASE + "/cars", wait_until="domcontentloaded", timeout=60000)
    page.wait_for_timeout(4000)
    result["fleet_media_count_label"] = page.text_content("#fleetMediaCount")
    result["ribbon_photos"] = page.locator("#regionRibbon img.stage-photo").count()
    result["fleet_card_photos"] = page.locator("#carsGrid img.stage-photo").count()
    result["fleet_card_canvas_fallbacks"] = page.locator("#carsGrid canvas[data-car-scene]").count()
    result["fleet_credits"] = page.locator("#carsGrid .stage-credit").count()
    result["fleet_broken"] = broken_imgs(page, "#regionRibbon img.stage-photo, #carsGrid img.stage-photo")
    # Search a known-photographed make so assertions don't depend on page 1 mix
    page.fill("#fleetSearch", "Porsche")
    page.wait_for_timeout(1000)
    result["fleet_search_photos"] = page.locator("#carsGrid img.stage-photo").count()
    result["fleet_search_broken"] = broken_imgs(page, "#carsGrid img.stage-photo")
    page.screenshot(path="screenshots/fleet-porsche-search.png")

    # ---- Detail drawer / angle tour ----
    page.evaluate("() => window.NyumbaCarsPage && window.NyumbaCarsPage.openVehicle('porsche-911-gt3-rs-992')")
    page.wait_for_timeout(2500)
    result["detail_photo_visible"] = page.evaluate(
        """() => { const w = document.querySelector('[data-tour-photo]');
            const img = document.querySelector('[data-tour-photo-img]');
            return !!(w && !w.hidden && img && img.complete && img.naturalWidth > 0); }"""
    )
    result["detail_img"] = page.evaluate(
        "() => (document.querySelector('[data-tour-photo-img]') || {}).getAttribute('src')"
    )
    page.screenshot(path="screenshots/fleet-detail.png")
    result["detail_credit"] = page.text_content("[data-tour-credit]")
    result["detail_title"] = page.text_content("#detailTitle")

    browser.close()

ok = (
    result["home_hero_photo_visible"]
    and result["featured_reel_photo_visible"]
    and result["home_arrival_photos"] > 0
    and result["ribbon_photos"] > 0
    and (result["fleet_card_photos"] > 0 or result.get("fleet_search_photos", 0) > 0)
    and result["detail_photo_visible"]
    and bool(result["detail_credit"])
    and not result["home_broken"]
    and not result["fleet_broken"]
    and not result.get("fleet_search_broken", ["x"])
    and not result["errors"]
)
print(json.dumps(result, indent=2))
print("PHOTOS-UI:", "OK" if ok else "FAIL")
sys.exit(0 if ok else 1)
