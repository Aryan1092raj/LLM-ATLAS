import sys
import unittest
from datetime import date
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "scripts"))

from indexnow import changed_urls


class ChangedUrls(unittest.TestCase):
    def test_keeps_only_pages_changed_this_week(self):
        sitemap = (
            "<url><loc>https://x.dev/new?a=1&amp;b=2</loc><lastmod>2027-01-01</lastmod></url>\n"
            "<url><loc>https://x.dev/undated</loc></url>\n"
            "<url><loc>https://x.dev/edge</loc><lastmod>2026-12-25</lastmod></url>\n"
            "<url><loc>https://x.dev/old</loc><lastmod>2026-12-24</lastmod></url>"
        )
        self.assertEqual(changed_urls(sitemap, date(2027, 1, 1)), ["https://x.dev/new?a=1&b=2", "https://x.dev/edge"])


if __name__ == "__main__":
    unittest.main()
