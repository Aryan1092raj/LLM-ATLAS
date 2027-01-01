"""
Registry stage: a wide list of publicly discoverable models.

Writes public/registry.json, kept apart from data.json so models without prices
or scores can be found. Shape and tier rules: docs/atlas-v2-contract.md.

Run after enrich, so `page` links match data.json:
    python3 pipeline/registry.py
"""
from __future__ import annotations

import json
import os
import re
import sys
import time
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import Request, urlopen

sys.path.insert(0, str(Path(__file__).resolve().parent))

from fetchers.huggingface import BASE_URL as HF_URL, LINK_NEXT_RE
from lib import (
    CANONICAL_PATH,
    DEFAULT_TIMEOUT,
    ROOT,
    USER_AGENT,
    RunStats,
    configure_logging,
    fetch_json,
    http_get,
    log,
    now,
    read_json,
    write_json,
    write_run,
)


REGISTRY_PATH = ROOT / "public" / "registry.json"

# Pipeline tag -> pages of the most downloaded models.
HF_TAGS = {
    "text-generation": 2,
    "image-text-to-text": 2,
    "any-to-any": 1,
    "automatic-speech-recognition": 1,
    "text-to-speech": 1,
    "feature-extraction": 1,
    "sentence-similarity": 1,
    "text-to-image": 1,
}
HF_EXPAND = ["baseModels", "downloads", "likes", "createdAt", "tags", "pipeline_tag", "gated", "author"]
# Hugging Face gives this date to every repo older than its creation records.
HF_UNKNOWN_CREATED = "2022-03-02T23:29:04"

OPENROUTER_URL = "https://openrouter.ai/api/v1/models?output_modalities=all"
OPENROUTER_TASKS = {
    "text": "text-generation",
    "image": "text-to-image",
    "audio": "text-to-audio",
    "speech": "text-to-speech",
    "transcription": "automatic-speech-recognition",
    "embeddings": "feature-extraction",
    "rerank": "text-ranking",
    "video": "text-to-video",
}

OLLAMA_URL = "https://ollama.com/library"
OLLAMA_LINK_RE = re.compile(r'href="/library/([^"/:?#]+)"')

CORE_DOWNLOADS = 10_000
EMERGING_DAYS = 90
FIELDS = ("id", "publisher", "task", "sources", "tier", "downloads", "likes", "created_at",
          "license", "base_model", "relation", "page")


def _publisher(model_id: str) -> str:
    return model_id.split("/")[0]


def _known(record: dict) -> dict:
    return {k: v for k, v in record.items() if v is not None}


# ---------------------------------------------------------------------------
# Sources
# ---------------------------------------------------------------------------

def fetch_hf_page(url: str) -> tuple[list[dict], str | None]:
    """Fetch one page; returns (models, next page URL). lib.http_get hides the Link header."""
    last_err = None
    for attempt in range(3):
        try:
            with urlopen(Request(url, headers={"User-Agent": USER_AGENT}), timeout=DEFAULT_TIMEOUT) as resp:
                following = LINK_NEXT_RE.search(resp.headers.get("Link") or "")
                return json.loads(resp.read()), following.group(1) if following else None
        except (OSError, ValueError) as e:
            last_err = e
            log.warning("GET %s failed (attempt %d/3): %s", url, attempt + 1, e)
            time.sleep(2 ** attempt)
    raise RuntimeError(f"GET {url} failed after 3 attempts: {last_err}")


def parse_huggingface(model: dict) -> dict | None:
    downloads, likes = model.get("downloads"), model.get("likes")
    if model.get("private") or ((downloads or 0) < 50 and (likes or 0) < 5):
        return None
    base = model.get("baseModels") or {}
    base_id = next((m["id"] for m in base.get("models") or [] if m.get("id")), None)
    created = model.get("createdAt") or ""
    return _known({
        "id": model["id"],
        "publisher": model.get("author") or _publisher(model["id"]),
        "task": model["pipeline_tag"],
        "downloads": downloads,
        "likes": likes,
        "created_at": created[:10] if created and not created.startswith(HF_UNKNOWN_CREATED) else None,
        "license": next((t[len("license:"):] for t in model.get("tags") or [] if t.startswith("license:")), None),
        "base_model": base_id,
        "relation": base.get("relation") if base_id else None,
    })


def fetch_huggingface() -> list[dict]:
    records = []
    for tag, download_pages in HF_TAGS.items():
        for sort, pages in (("downloads", download_pages), ("trendingScore", 1)):
            query = {"pipeline_tag": tag, "sort": sort, "direction": -1, "limit": 1000, "expand": HF_EXPAND}
            url: str | None = f"{HF_URL}?{urlencode(query, doseq=True)}"
            for _ in range(pages):
                models, url = fetch_hf_page(url)
                # The query already fixes the tag; a record may omit it.
                records += [parse_huggingface({"pipeline_tag": tag, **m}) for m in models]
                if not url:
                    break
    return [r for r in records if r]


def parse_openrouter(model: dict) -> dict | None:
    model_id = model["id"]
    if ":" in model_id or model_id.startswith(("~", "openrouter/")):
        return None
    outputs = (model.get("architecture") or {}).get("output_modalities") or []
    if len(outputs) > 1:
        task = "any-to-any"
    else:
        task = OPENROUTER_TASKS.get(outputs[0], "other") if outputs else "other"
    created = model.get("created")
    hf_id = model.get("hugging_face_id") or model_id
    return _known({
        "id": hf_id,
        "also": model_id,
        "publisher": _publisher(hf_id),
        "task": task,
        "created_at": datetime.fromtimestamp(created, timezone.utc).date().isoformat() if created else None,
    })


def fetch_openrouter() -> list[dict]:
    models = fetch_json(OPENROUTER_URL, use_cache=False)["data"]
    return [r for r in map(parse_openrouter, models) if r]


def fetch_ollama() -> list[dict]:
    page = http_get(OLLAMA_URL, use_cache=False).decode("utf-8")
    return [
        {"id": f"ollama/{name}", "publisher": "ollama", "task": "text-generation"}
        for name in sorted(set(OLLAMA_LINK_RE.findall(page)))
    ]


# Earlier sources win when two give the same field.
SOURCES = {
    "huggingface": fetch_huggingface,
    "openrouter": fetch_openrouter,
    "ollama": fetch_ollama,
}


def earlier_records(source: str, previous: list[dict], pages: dict[str, str]) -> list[dict]:
    """Rebuild what a source gave last time, for a run where it failed."""
    fields = {"id", "publisher", "task", "created_at"}
    if source == "huggingface":
        fields |= {"downloads", "likes", "license", "base_model", "relation"}
    records = []
    for entry in previous:
        if source in entry["sources"]:
            record = {k: v for k, v in entry.items() if k in fields}
            # The page may have come from an OpenRouter id that the entry does not show.
            if "page" in entry and entry["id"].lower() not in pages:
                record["also"] = entry["page"]
            records.append(record)
    return records


# ---------------------------------------------------------------------------
# Merge
# ---------------------------------------------------------------------------

def atlas_models(canonical: dict) -> dict[str, str]:
    """Model id -> company key for every model in data.json."""
    return {m["id"]: key for key, c in canonical["companies"].items() for m in c.get("models") or []}


def index_pages(canonical: dict) -> dict[str, str]:
    """Lowercase id or alias -> data.json id. An id beats another model's alias."""
    pages: dict[str, str] = {}
    for model_id in atlas_models(canonical):
        pages.setdefault(model_id.lower(), model_id)
    for company in canonical["companies"].values():
        for model in company.get("models") or []:
            for alias in model.get("aliases") or []:
                pages.setdefault(alias.lower(), model["id"])
    return pages


def tier(entry: dict, today: date) -> str:
    if "page" in entry:
        return "core"
    if "base_model" in entry:
        return "community"
    if entry.get("downloads", 0) >= CORE_DOWNLOADS:
        return "core"
    if entry.get("created_at", "") >= (today - timedelta(days=EMERGING_DAYS)).isoformat():
        return "emerging"
    return "other"


def build(records: dict[str, list[dict]], canonical: dict, today: date) -> list[dict]:
    pages = index_pages(canonical)
    entries: dict[str, dict] = {}
    for source, found in records.items():
        for record in found:
            record = dict(record)
            also = record.pop("also", record["id"])
            key = record["id"].lower()
            page = entries.get(key, {}).get("page") or pages.get(key)
            also_page = pages.get(also.lower())
            if page and also_page and page != also_page:
                # Two pages on this site share one repo; each keeps its own entry.
                record.update(id=also, publisher=_publisher(also))
                key, page = also.lower(), also_page
            entry = entries.setdefault(key, {"sources": []})
            for field, value in record.items():
                entry.setdefault(field, value)
            if page or also_page:
                entry["page"] = page or also_page
            if source not in entry["sources"]:
                entry["sources"].append(source)

    linked = {e["page"].lower() for e in entries.values() if "page" in e}
    for model_id, company in atlas_models(canonical).items():
        if model_id.lower() not in linked:
            entries.setdefault(model_id.lower(), {
                "id": model_id,
                "publisher": _publisher(model_id) if "/" in model_id else company,
                "task": "text-generation",  # data.json holds only text models
                "sources": [],
                "page": model_id,
            })

    for entry in entries.values():
        entry["tier"] = tier(entry, today)
    return sorted(
        ({k: e[k] for k in FIELDS if k in e} for e in entries.values()),
        key=lambda e: e["id"],
    )


# ---------------------------------------------------------------------------
# Driver
# ---------------------------------------------------------------------------

def write_registry(path: Path, models: list[dict]) -> None:
    """Like lib.write_json, but compact with one model per line."""
    rows = ",\n".join(json.dumps(m, ensure_ascii=False, separators=(",", ":")) for m in models)
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(path.suffix + ".tmp")
    tmp.write_text(f'{{"generated_at":"{now()}","models":[\n{rows}\n]}}\n', encoding="utf-8")
    os.replace(tmp, path)


def _short_name(repo: str) -> str:
    return re.sub(r"[^a-z0-9]", "", repo.split("/")[-1].lower())


def link_repos(canonical: dict, models: list[dict]) -> bool:
    """Set hugging_face_repo on data.json models. Returns whether anything changed."""
    repos: dict[str, list[str]] = {}
    for entry in models:
        if "page" in entry and "huggingface" in entry["sources"]:
            repos.setdefault(entry["page"], []).append(entry["id"])
    changed = False
    for company in canonical["companies"].values():
        for model in company["models"]:
            found = repos.get(model["id"], [])
            if len(found) != 1:
                # No repo or several: accept only one named like the model.
                source = re.fullmatch(r"https://huggingface\.co/([^/]+/[^/]+)",
                                      (model.get("architecture_specs") or {}).get("source_url") or "")
                named = found + ([source[1]] if source else [])
                found = [r for r in named if _short_name(r) == _short_name(model["id"])]
            if found and model.get("hugging_face_repo") != found[0]:
                model["hugging_face_repo"] = found[0]
                changed = True
    return changed


def set_listed_dates(canonical: dict, models: list[dict]) -> bool:
    """Set listed_at, the earliest day a source listed the model. Returns whether anything changed."""
    listed: dict[str, list[dict]] = {}
    for entry in models:
        if "page" in entry and "created_at" in entry:
            listed.setdefault(entry["page"], []).append(entry)
    changed = False
    for company in canonical["companies"].values():
        for model in company["models"]:
            days = [e["created_at"] for e in listed.get(model["id"], [])
                    if "huggingface" not in e["sources"] or e["id"] == model.get("hugging_face_repo")]
            if days and model.get("listed_at") != min(days):
                model["listed_at"] = min(days)
                changed = True
    return changed


def main(path: Path = REGISTRY_PATH) -> int:
    configure_logging()
    stats = RunStats(source="registry")
    try:
        canonical = read_json(CANONICAL_PATH)
        previous = read_json(path)["models"] if path.exists() else []
        records = {}
        for source, fetch in SOURCES.items():
            earlier = earlier_records(source, previous, index_pages(canonical))
            try:
                records[source] = fetch()
                if not records[source]:
                    raise RuntimeError("no models returned")
                if len(records[source]) < len(earlier) / 2:
                    raise RuntimeError(f"only {len(records[source])} models returned, {len(earlier)} last time")
            except Exception as e:
                stats.add_error(f"{source}: {type(e).__name__}: {e}")
                records[source] = earlier

        models = build(records, canonical, date.today())
        if models == previous:
            log.info("registry: no changes")
        else:
            write_registry(path, models)
            log.info("registry: wrote %d models to %s", len(models), path)
        linked = link_repos(canonical, models)
        if set_listed_dates(canonical, models) or linked:
            write_json(CANONICAL_PATH, canonical)
        known = {m["id"].lower() for m in previous}
        stats.matched_to_existing = sum(m["id"].lower() in known for m in models)
        stats.new_models_found = len(models) - stats.matched_to_existing
    except Exception as e:
        stats.add_error(f"{type(e).__name__}: {e}")
    write_run(stats)
    return 1 if stats.errors else 0


if __name__ == "__main__":
    raise SystemExit(main())
