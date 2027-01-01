"""Tell IndexNow search engines (Bing and others) which pages changed this week. Sends public sitemap URLs only."""
import json
import re
from datetime import date, timedelta
from html import unescape
from urllib.request import Request, urlopen

HOST = "llm-atlas.pages.dev"
# Public by design: the same value is served at /<key>.txt to prove ownership.
KEY = "7c1e5f0a9b3d4e62a8f14d7b60c29e35"


def changed_urls(sitemap: str, today: date, days: int = 7) -> list[str]:
    """URLs whose lastmod is at most `days` days old."""
    oldest = (today - timedelta(days=days)).isoformat()
    rows = re.findall(r"<loc>(.*?)</loc><lastmod>(.*?)</lastmod>", sitemap)
    return [unescape(url) for url, lastmod in rows if lastmod >= oldest]


def main() -> None:
    headers = {"User-Agent": "sitemap-submitter/1.0"}
    with urlopen(Request(f"https://{HOST}/sitemap.xml", headers=headers), timeout=30) as resp:
        urls = changed_urls(resp.read().decode(), date.today())
    if not urls:
        print("No pages changed in the last 7 days")
        return
    body = json.dumps({"host": HOST, "key": KEY, "keyLocation": f"https://{HOST}/{KEY}.txt", "urlList": urls}).encode()
    headers["Content-Type"] = "application/json; charset=utf-8"
    with urlopen(Request("https://api.indexnow.org/indexnow", data=body, headers=headers), timeout=30) as resp:
        print(f"IndexNow answered {resp.status} for {len(urls)} URLs")


if __name__ == "__main__":
    main()
