"""
LMArena fetcher (via official Hugging Face dataset lmarena-ai/leaderboard-dataset).

Pulls direct parquet files from HF datasets repo for fast, rate-limit-free retrieval.
"""
from __future__ import annotations

import io
import json
import math
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from lib import (
    RunStats,
    configure_logging,
    fetch_json,
    http_get,
    raw_snapshot_path,
    write_json,
    write_run,
)

DATASET_API = "https://huggingface.co/api/datasets/lmarena-ai/leaderboard-dataset"
DATASET_REPO = "https://huggingface.co/datasets/lmarena-ai/leaderboard-dataset/resolve"
CONFIGS = ["text", "vision", "agent", "webdev"]
TEXT_CATEGORIES = {"coding": "Arena-ELO-Coding", "math": "Arena-ELO-Math", "creative_writing": "Arena-ELO-Creative-Writing", "instruction_following": "Arena-ELO-Instruction-Following"}


def _present(value: Any) -> bool:
    if value is None:
        return False
    try:
        return math.isfinite(float(value))
    except (TypeError, ValueError):
        return str(value).strip().lower() not in ("", "nan", "nat", "none")


def _date(value: Any) -> str | None:
    if not _present(value):
        return None
    if hasattr(value, "date"):
        value = value.date()
    if hasattr(value, "isoformat"):
        return value.isoformat()[:10]
    return str(value)[:10]


def _dataset_revision() -> str | None:
    try:
        payload = fetch_json(DATASET_API)
        sha = payload.get("sha") if isinstance(payload, dict) else None
        return str(sha) if sha else None
    except Exception:
        return None


def fetch(stats: RunStats | None = None) -> list[dict]:
    """Fetch Arena leaderboard snapshot from lmarena-ai/leaderboard-dataset on HF via Parquet.

    A board that fails is left out whole, so its stored scores stay, and is recorded in stats.
    """
    now = datetime.now(timezone.utc).isoformat(timespec="seconds")
    out: list[dict] = []
    seen_models: set[str] = set()
    log = __import__("logging").getLogger("pipeline")

    import pandas as pd

    revision = _dataset_revision()
    repo_revision = revision or "main"

    for config_name in CONFIGS:
        parquet_url = f"{DATASET_REPO}/{repo_revision}/{config_name}/latest-00000-of-00001.parquet"
        start = len(out)
        try:
            df = pd.read_parquet(io.BytesIO(http_get(parquet_url)))
            for _, row in df.iterrows():
                name = row.get("model_name") or row.get("name")
                score = row.get("rating")
                if score is None:
                    score = row.get("score")
                if score is None:
                    score = row.get("elo")

                if not name or not _present(score):
                    continue

                category = str(row.get("category", "overall") or "overall").lower()
                category_bench = TEXT_CATEGORIES.get(category) if config_name == "text" else None
                if category != "overall" and not category_bench:
                    continue

                bench_name = category_bench or {"text": "Arena-ELO", "agent": "Arena-Agent"}.get(config_name, f"Arena-ELO-{config_name.title()}")
                key = f"{name}:{bench_name}"
                if key in seen_models:
                    continue
                seen_models.add(key)

                # Agent scores are small effect sizes (about -0.3 to 0.4), not Elo ratings.
                digits = 4 if config_name == "agent" else 2
                record = {
                    "model_name": str(name),
                    "benchmark_name": bench_name,
                    "score": round(float(score), digits),
                    "source": "lmarena-hf",
                    "source_url": parquet_url,
                    "fetched_at": now,
                }
                if revision:
                    record["source_revision"] = revision
                # The Elo boards and the agent board name these columns differently.
                for key, columns in (
                    ("score_lower", ("rating_lower", "score_ci_lower")),
                    ("score_upper", ("rating_upper", "score_ci_upper")),
                    ("sample_count", ("vote_count", "session_count")),
                ):
                    value = next((row.get(c) for c in columns if _present(row.get(c))), None)
                    if value is not None:
                        record[key] = int(value) if key == "sample_count" else round(float(value), digits)
                published = _date(row.get("leaderboard_publish_date"))
                if published:
                    record["published_at"] = published
                if config_name == "agent":
                    for key in ("cost_per_task_p50", "output_tokens_per_task_p50"):
                        value = row.get(key)
                        if _present(value):
                            record[key] = round(float(value), 4)
                out.append(record)
        except Exception as e:
            log.warning("failed fetching parquet for config %s (%s)", config_name, e)
            del out[start:]
            if stats:
                stats.add_error(f"{config_name}: {type(e).__name__}: {e}")
            continue

    if not out:
        raise RuntimeError("No arena records could be fetched from lmarena-ai/leaderboard-dataset parquet")
    return out


def main() -> int:
    configure_logging()
    stats = RunStats(source="arena")
    try:
        records = fetch(stats)
        path = raw_snapshot_path("arena")
        write_json(path, records)
        log = __import__("logging").getLogger("pipeline")
        log.info("wrote %d arena rows to %s", len(records), path)
        stats.matched_to_existing = len(records)
    except Exception as e:
        stats.add_error(f"{type(e).__name__}: {e}")
        write_run(stats)
        return 1
    write_run(stats)
    return 1 if stats.errors else 0


if __name__ == "__main__":
    raise SystemExit(main())
