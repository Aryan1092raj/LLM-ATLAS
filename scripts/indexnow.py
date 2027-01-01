"""Tell IndexNow search engines (Bing and others) which pages exist. Sends public sitemap URLs only."""
import json
import re
from html import unescape
from urllib.request import Request, urlopen

HOST = "llm-atlas.pages.dev"
# Public by design: the same value is served at /<key>.txt to prove ownership.
KEY = "7c1e5f0a9b3d4e62a8f14d7b60c29e35"


def main() -> None:
    headers = {"User-Agent": "sitemap-submitter/1.0"}
    with urlopen(Request(f"https://{HOST}/sitemap.xml", headers=headers), timeout=30) as resp:
        urls = [unescape(u) for u in re.findall(r"<loc>(.*?)</loc>", resp.read().decode())]
    body = json.dumps({"host": HOST, "key": KEY, "keyLocation": f"https://{HOST}/{KEY}.txt", "urlList": urls}).encode()
    headers["Content-Type"] = "application/json; charset=utf-8"
    with urlopen(Request("https://api.indexnow.org/indexnow", data=body, headers=headers), timeout=30) as resp:
        print(f"IndexNow answered {resp.status} for {len(urls)} URLs")


if __name__ == "__main__":
    main()
