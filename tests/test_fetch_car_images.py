import importlib.util
import tempfile
import unittest
from datetime import datetime, timezone
from pathlib import Path
from unittest.mock import patch


MODULE_PATH = Path(__file__).resolve().parents[1] / "scripts" / "fetch_car_images.py"
SPEC = importlib.util.spec_from_file_location("fetch_car_images", MODULE_PATH)
fetcher = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(fetcher)


class FetchCarImagesTests(unittest.TestCase):
    def setUp(self):
        fetcher.WIKIMEDIA_DEFERRED = False

    def test_retry_after_accepts_seconds_and_http_date(self):
        now = datetime(2026, 12, 28, 12, 0, 0, tzinfo=timezone.utc)
        self.assertEqual(fetcher.retry_after_seconds("12", now), 12)
        self.assertEqual(fetcher.retry_after_seconds("Mon, 28 Dec 2026 12:00:20 GMT", now), 20)

    def test_noncommercial_cc_license_is_rejected(self):
        self.assertTrue(fetcher.COMMERCIAL_RE.search("CC BY-SA 4.0"))
        self.assertFalse(fetcher.COMMERCIAL_RE.search("CC BY-NC-SA 4.0"))

    def test_class_letter_is_required_for_mercedes_class_nameplates(self):
        s_class = {"slug": "s-class", "make": "Mercedes-Benz", "model": "S-Class (W223)"}
        self.assertTrue(fetcher.identity_ok(s_class, "File:Mercedes-Benz S-Class W223.jpg"))
        self.assertFalse(fetcher.identity_ok(s_class, "File:Mercedes-Benz Concept CLA Class.jpg"))

    def test_sibling_model_name_is_rejected(self):
        swift = {"slug": "swift", "make": "Maruti Suzuki", "model": "Swift"}
        dzire = {"slug": "dzire", "make": "Maruti Suzuki", "model": "Dzire"}
        title = "File:Maruti Suzuki Swift Dzire sedan.jpg"
        self.assertIs(fetcher.sibling_model_conflict(swift, title, [swift, dzire]), dzire)

    def test_normalizer_rejects_small_or_portrait_images(self):
        from PIL import Image
        import io

        def encoded(size):
            out = io.BytesIO()
            Image.new("RGB", size, "white").save(out, "JPEG")
            return out.getvalue()

        self.assertIsNone(fetcher.normalized_jpeg_bytes(encoded((899, 600))))
        self.assertIsNone(fetcher.normalized_jpeg_bytes(encoded((600, 900))))
        self.assertIsNotNone(fetcher.normalized_jpeg_bytes(encoded((900, 600))))

    def test_commons_busy_response_is_deferred_and_not_cached(self):
        with tempfile.TemporaryDirectory() as temp:
            cache_path = Path(temp) / "busy.json"
            with patch.object(fetcher, "cache_key", return_value=cache_path), patch.object(
                fetcher, "http_get_json", return_value={"error": {"code": "cirrussearch-too-busy-error"}}
            ):
                with self.assertRaises(fetcher.RateLimitDeferred):
                    fetcher.cached_json("busy", "https://example.invalid/api")
            self.assertFalse(cache_path.exists())

    def test_pixabay_is_skipped_without_key(self):
        with patch.object(fetcher, "PIXABAY_API_KEY", None), patch.object(fetcher, "http_get_json") as request:
            self.assertEqual(fetcher.pixabay_candidates("Honda Civic"), [])
            request.assert_not_called()

    def test_pixabay_rate_limit_names_the_provider(self):
        with patch.object(fetcher, "PIXABAY_API_KEY", "configured"), patch.object(
            fetcher, "cached_json", side_effect=fetcher.RateLimitDeferred(503)
        ):
            with self.assertRaises(fetcher.RateLimitDeferred) as raised:
                fetcher.pixabay_candidates("Honda Civic")
        self.assertEqual(raised.exception.provider, "Pixabay")

    def test_commons_is_skipped_without_contact_email(self):
        with patch.dict(fetcher.os.environ, {"MEDIA_CONTACT_EMAIL": ""}), patch.object(
            fetcher, "cached_json"
        ) as request:
            self.assertEqual(fetcher.commons_candidates("Honda Civic"), [])
            request.assert_not_called()

    def test_commons_503_disables_more_wikimedia_requests_this_wave(self):
        with patch.dict(fetcher.os.environ, {"MEDIA_CONTACT_EMAIL": "contact"}), patch.object(
            fetcher, "cached_json", side_effect=fetcher.RateLimitDeferred(503)
        ) as request:
            with self.assertRaises(fetcher.RateLimitDeferred) as raised:
                fetcher.commons_candidates("Honda Civic")
            self.assertEqual(raised.exception.provider, "Wikimedia Commons")
            self.assertEqual(fetcher.commons_candidates("Toyota Corolla"), [])
        request.assert_called_once()

    def test_missing_all_providers_is_detected_without_requests(self):
        with patch.dict(fetcher.os.environ, {"MEDIA_CONTACT_EMAIL": ""}), patch.object(
            fetcher, "OPENVERSE_CLIENT_ID", None
        ), patch.object(fetcher, "OPENVERSE_CLIENT_SECRET", None), patch.object(
            fetcher, "PIXABAY_API_KEY", None
        ):
            self.assertEqual(fetcher.configured_image_providers(), [])

    def test_commons_busy_falls_back_to_pixabay(self):
        vehicle = {"slug": "porsche-911-carrera-992", "make": "Porsche", "model": "911 Carrera (992)", "year": 2024}
        candidate = {
            "page": {"title": "File:2024 Porsche 911 Carrera 992.jpg"},
            "info": {
                "url": "https://images.example.invalid/porsche.jpg",
                "descriptionurl": "https://pixabay.example.invalid/photo/porsche",
                "width": 1600,
                "height": 900,
                "mime": "image/jpeg",
                "extmetadata": {
                    "LicenseShortName": {"value": "Pixabay Content License"},
                    "Artist": {"value": "Example Creator"},
                },
            },
        }
        with patch.object(fetcher, "commons_candidates", side_effect=fetcher.RateLimitDeferred(503)), patch.object(
            fetcher, "openverse_candidates", return_value=[]
        ), patch.object(fetcher, "pixabay_candidates", return_value=[candidate]):
            best, _tried = fetcher.find_photo(vehicle, fleet=[vehicle], exclude_sources=set())
        self.assertIsNotNone(best)
        self.assertEqual(best[1]["page"]["title"], candidate["page"]["title"])

    def test_commons_busy_with_empty_pixabay_results_skips_slot_instead_of_halting(self):
        vehicle = {"slug": "honda-civic", "make": "Honda", "model": "Civic", "year": 2024}
        with patch.object(fetcher, "PIXABAY_API_KEY", "configured"), patch.object(
            fetcher, "OPENVERSE_CLIENT_ID", None
        ), patch.object(fetcher, "OPENVERSE_CLIENT_SECRET", None), patch.object(
            fetcher, "commons_candidates", side_effect=fetcher.RateLimitDeferred(503, provider="Wikimedia Commons")
        ), patch.object(fetcher, "openverse_candidates", return_value=[]), patch.object(
            fetcher, "pixabay_candidates", return_value=[]
        ) as pixabay:
            best, _tried = fetcher.find_photo(vehicle, fleet=[vehicle], exclude_sources=set())
        self.assertIsNone(best)
        self.assertEqual(pixabay.call_count, 2)

    def test_alternate_targets_distribute_exactly_across_fleet(self):
        targets = [fetcher.alternate_target_count(392, index, 326) for index in range(326)]
        self.assertEqual(sum(targets), 392)
        self.assertEqual(targets.count(2), 66)
        self.assertEqual(targets.count(1), 260)

    def test_alternate_slot_uses_canonical_view_query(self):
        vehicle = {"slug": "porsche-911-carrera-992", "make": "Porsche", "model": "911 Carrera (992)", "year": 2024}
        candidate = {
            "page": {"title": "File:2024 Porsche 911 Carrera 992 front view.jpg"},
            "info": {
                "url": "https://images.example.invalid/porsche-front.jpg",
                "descriptionurl": "https://commons.example.invalid/porsche-front",
                "width": 1600,
                "height": 900,
                "mime": "image/jpeg",
                "extmetadata": {
                    "LicenseShortName": {"value": "CC BY-SA 4.0"},
                    "Artist": {"value": "Example Creator"},
                },
            },
        }
        with patch.object(fetcher, "commons_candidates", return_value=[candidate]), patch.object(
            fetcher, "args_global", type("DryRun", (), {"dry_run": True})()
        ), patch.object(fetcher.time, "sleep"):
            entry = fetcher.fetch_angle(vehicle, "front", 100, fleet=[vehicle], slot_name="alternate_001")
        self.assertEqual(entry["src"], "media/cars/porsche-911-carrera-992/alternate_001.jpg")


if __name__ == "__main__":
    unittest.main()
