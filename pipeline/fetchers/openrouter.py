"""
OpenRouter fetcher.

Endpoint: https://openrouter.ai/api/v1/models

Returns the full model catalog with per-model pricing (prompt/completion in
USD per 1M tokens), context window, provider list, and a canonical id.

Per TRD §3: free, no auth required for model list; daily cadence.

Output schema (one element per model):
    {
      "id": "openai/gpt-4o",
      "name": "GPT-4o",
      "context_window": 128000,
      "pricing_prompt_per_m": 2.5,
      "pricing_completion_per_m": 10.0,
      "provider": "openrouter",
      "fetched_at": "2026-07-29T00:00:00Z"
    }
"""
from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from lib import (
    DATA_RAW,
    RunStats,
    configure_logging,
    fetch_json,
    raw_snapshot_path,
    write_run,
)


URL = "https://openrouter.ai/api/v1/models"


def normalize(model: dict, now: str) -> dict:
    pricing = model.get("pricing") or {}
    # OpenRouter exposes prices as USD per token; convert to USD per 1M tokens.
    p_in = _to_per_million(pricing.get("prompt"))
    p_out = _to_per_million(pricing.get("completion"))
    p_cache_read = _to_per_million(pricing.get("input_cache_read"))
    p_cache_write = _to_per_million(pricing.get("input_cache_write"))
    arch = model.get("architecture") or {}
    return {
        "id": model.get("id") or model.get("slug"),
        "name": model.get("name") or model.get("id"),
        "context_window": model.get("context_length") or model.get("top_provider", {}).get("context_length"),
        "modality": arch.get("input_modalities"),
        "pricing_prompt_per_m": p_in,
        "pricing_completion_per_m": p_out,
        "cache_read_price_per_m": p_cache_read,
        "cache_write_price_per_m": p_cache_write,
        "provider": "openrouter",
        "raw": {
            "id": model.get("id"),
            "created": model.get("created"),
            "context_length": model.get("context_length"),
            "hugging_face_id": model.get("hugging_face_id"),
            "per_request_limits": model.get("per_request_limits"),
        },
        "fetched_at": now,
    }


def _to_per_million(per_token: str | float | None) -> float | None:
    if per_token is None:
        return None
    try:
        price = round(float(per_token) * 1_000_000, 6)
    except (TypeError, ValueError):
        return None
    # OpenRouter uses -1 for "varies by routed model".
    return price if price >= 0 else None


def fetch() -> list[dict]:
    """Fetch and normalize the OpenRouter catalog. Returns list of records."""
    from datetime import datetime, timezone

    now = datetime.now(timezone.utc).isoformat(timespec="seconds")
    payload = fetch_json(URL)
    models = payload.get("data", payload) if isinstance(payload, dict) else payload
    def has_text_output(model: dict) -> bool:
        arch = model.get("architecture") or {}
        outputs = arch.get("output_modalities")
        if outputs is not None:
            return "text" in outputs
        modality = arch.get("modality")
        return bool(modality) and "text" in modality.split("->")[-1]

    return [normalize(m, now) for m in (models or []) if has_text_output(m)]


def main() -> int:
    configure_logging()
    stats = RunStats(source="openrouter")
    try:
        records = fetch()
        if not records:
            raise RuntimeError("OpenRouter returned no text models")
        path = raw_snapshot_path("openrouter")
        from lib import write_json
        write_json(path, records)
        log = __import__("logging").getLogger("pipeline")
        log.info("wrote %d models to %s", len(records), path)
        stats.matched_to_existing = len(records)
    except Exception as e:
        stats.add_error(f"{type(e).__name__}: {e}")
        write_run(stats)
        return 1
    write_run(stats)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
