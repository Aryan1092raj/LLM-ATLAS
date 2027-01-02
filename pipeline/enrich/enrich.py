"""
Enrichment stage per TRD §5.4.

For each new candidate from normalize.py:
  1. Try to fetch Hugging Face `config.json` for the model.
  2. Classify into a family (dense / moe / hybrid_attention_ssm / looped /
     multimodal) from config fields and the candidate name.
  3. Decide disclosure:
       - open_weight if HF config.json was fetched
       - closed_undisclosed otherwise (e.g., discovered only via OpenRouter /
         Arena with no HF repo)
  4. Write a `pending_enrichment` record into data/processed/data.json,
     then promote `auto_added` → `enriched` (config known) → `complete`
     (also has ≥1 benchmark).
  5. For every model missing pricing or benchmarks, attempt to attach
     matching records from the leaderboard and arena raw snapshots.
  6. Log everything to pipeline_runs.jsonl.

Run:
    python -m pipeline.enrich
"""
from __future__ import annotations

import copy
import json
import re
import sys
from dataclasses import dataclass
from datetime import date
from functools import cache
from pathlib import Path
from typing import Any

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from lib import (
    CANONICAL_PATH,
    DATA_PROCESSED,
    DATA_RAW,
    RunStats,
    configure_logging,
    http_get,
    now,
    read_json,
    write_json,
    write_run,
)
from resolve.normalize import canonical_id, normalize_name


# ---------------------------------------------------------------------------
# Family classification
# ---------------------------------------------------------------------------

# config.json model types whose published architecture is a plain dense text transformer.
DENSE_MODEL_TYPES = {
    "bloom", "falcon", "gemma", "gemma2", "gemma3_text", "gpt2", "gpt_neox", "gptj", "granite",
    "hunyuan_v1_dense", "internlm3", "llama", "mistral", "olmo", "olmo2", "opt", "phi", "phi3",
    "qwen2", "qwen3", "smollm3", "stablelm", "starcoder2",
}


def classify_family(name: str, config: dict | None, raw: dict | None) -> str:
    """Pick a family from config signals, then from the name. "unknown" when neither says."""
    n = (name or "").lower()
    mt = ((config or {}).get("model_type") or "").lower()
    if config:
        if "mamba" in mt or "ssm" in mt or "hybrid" in mt or mt.startswith("nemotron_h"):
            return "hybrid_attention_ssm"
        if "moe" in mt or any(config.get(k) for k in ("num_local_experts", "num_experts", "n_routed_experts", "moe")):
            return "moe"
        if config.get("num_loops") and int(config.get("num_loops", 1)) > 1:
            return "looped"

    if any(k in n for k in ("mixtral", "moe", "dbrx", "deepseek-v3", "deepseek v3", "deepseek-r1", "deepseek r1", "deepseek-v4", "deepseek v4")) or re.search(r"\d+b[_-]?a\d+", n):
        if not any(k in n for k in ("lite", "tiny", "distill", "math-7b", "math-1.5b")):
            return "moe"
    if "mamba" in n or "jamba" in n or "rwkv" in n:
        return "hybrid_attention_ssm"
    if "nanbeige" in n:
        return "looped"
    if any(k in n for k in ("claude", "gemini", "4o", "vision")) or re.search(r"(^|_)(vl|ocr)(_|$)|vision|llava", mt):
        return "multimodal"
    return "dense" if mt in DENSE_MODEL_TYPES else "unknown"


# ---------------------------------------------------------------------------
# config.json fetch
# ---------------------------------------------------------------------------

def fetch_hf_config(model_id: str) -> dict | None:
    """Pull raw config.json from Hugging Face. Returns dict or None."""
    if not model_id or "/" not in model_id:
        return None
    url = f"https://huggingface.co/{model_id}/resolve/main/config.json"
    try:
        return json.loads(http_get(url, timeout=3, retries=1, use_cache=False))
    except (RuntimeError, ValueError):
        return None


def extract_specs(config: dict, fetched_at: str) -> dict:
    """Map HF config.json → our architecture_specs schema."""
    total = config.get("num_parameters")
    if total is None:
        total = config.get("n_params")
    
    active = total
    num_experts = (config.get("num_local_experts") or config.get("num_experts") or config.get("n_routed_experts"))
    
    if num_experts:
        # Do not estimate total parameters from expert activation counts.
        # Without a reliable total, preserve the missing value as None.
        total = config.get("num_parameters")
        if total is None:
            total = config.get("n_params")
        active = config.get("params_active")

    n_heads = config.get("num_attention_heads") or config.get("n_head")
    n_kv_heads = config.get("num_key_value_heads") or config.get("n_kv_head")
    rope = config.get("rope_theta")
    if rope is None and isinstance(config.get("rope_scaling"), dict):
        rope = config.get("rope_scaling", {}).get("factor")

    return {
        "disclosure": "open_weight",
        "params_total": total,
        "params_active": active,
        "model_type": config.get("model_type"),
        "attention_type": _attention_type(config, n_heads, n_kv_heads),
        "num_attention_heads": n_heads,
        "num_key_value_heads": n_kv_heads,
        "num_hidden_layers": config.get("num_hidden_layers") or config.get("n_layer"),
        "hidden_size": config.get("hidden_size") or config.get("d_model") or config.get("n_embd"),
        "num_local_experts": num_experts,
        "rope_theta": rope,
        "num_loops": config.get("num_loops"),
        "context_window": config.get("max_position_embeddings") or config.get("n_positions"),
        "tokenizer_vocab_size": config.get("vocab_size"),
        "license": config.get("license") if config.get("license") not in ("Check repo", "Open Source / Check Repo", "Unknown") else None,
        "source_url": f"https://huggingface.co/{config.get('_model_id', '')}",
        "fetched_at": fetched_at,
    }


def _attention_type(config: dict, n_heads: int | None = None, n_kv_heads: int | None = None) -> str | None:
    t = (config.get("model_type") or "").lower()
    if "mamba" in t or "ssm" in t:
        return "SSM"
    if "deepseek" in t or "mla" in t:
        return "MLA"
    if n_heads and n_kv_heads:
        if n_kv_heads == 1:
            return "MQA"
        if n_kv_heads < n_heads:
            return "GQA"
        if n_kv_heads == n_heads:
            return "MHA"
    if "llama" in t or "qwen" in t or "mistral" in t or "gemma" in t:
        return "GQA"
    return None


# ---------------------------------------------------------------------------
# Auto-add into canonical dataset
# ---------------------------------------------------------------------------

@dataclass
class NewModelDraft:
    raw_id: str
    name: str
    vendor: str
    source: str
    family: str
    disclosure: str
    specs: dict


def compute_confidence(disclosure: str, specs: dict, source_url: str | None = None) -> str:
    if disclosure == "open_weight" and (specs.get("num_hidden_layers") or specs.get("params_total")):
        return "verified"
    url = source_url or specs.get("source_url") or ""
    if url and "openrouter.ai" not in url:
        return "reported"
    return "undisclosed"


def is_open_weight_model(raw_id: str, name: str, vendor: str) -> bool:
    return False


def build_draft(candidate: dict, idx_data: dict) -> NewModelDraft:
    raw_id = candidate["raw_id"]
    name = candidate["name"]
    vendor = candidate.get("vendor") or "unknown"
    fetched_at = now()

    # 1. Try HF config.json (open-weight fast-path).
    hf_id = candidate.get("hugging_face_id") or raw_id
    config = fetch_hf_config(hf_id) if "/" in hf_id else None
    if config is not None:
        config["_model_id"] = hf_id
        specs = extract_specs(config, fetched_at)
        disclosure = "open_weight"
    elif candidate.get("hugging_face_id") or candidate["source"] == "huggingface":
        specs = {
            "disclosure": "open_weight",
            "context_window": None,
            "license": _license_for_id(hf_id if candidate.get("hugging_face_id") else raw_id),
            "fetched_at": fetched_at,
        }
        disclosure = "open_weight"
    else:
        specs = {
            "disclosure": "closed_undisclosed",
            "context_window": None,
            "license": "Proprietary (API)" if "openrouter" in candidate["source"] else None,
            "fetched_at": fetched_at,
        }
        disclosure = "closed_undisclosed"

    family = classify_family(name, config, candidate)

    hf_license = _license_for_id(hf_id if candidate.get("hugging_face_id") else raw_id)
    if hf_license:
        specs["license"] = hf_license
    return NewModelDraft(
        raw_id=raw_id,
        name=name,
        vendor=vendor,
        source=candidate["source"],
        family=family,
        disclosure=disclosure,
        specs=specs,
    )


def _model_key(model_id: str) -> str:
    """Id without vendor, separator-agnostic: Arena writes 4-6 where ids use 4.6."""
    return model_id.split("/")[-1].lower().replace(".", "-").replace(" ", "-")


@cache
def _hf_licenses() -> dict[str, str]:
    """Lowercase Hugging Face id -> license, from the latest crawl."""
    return {
        (record.get("id") or "").lower(): tag.split(":", 1)[1]
        for record in load_latest_raw("huggingface")
        for tag in record.get("tags") or []
        if isinstance(tag, str) and tag.startswith("license:")
    }


def _license_for_id(model_id: str | None) -> str | None:
    return _hf_licenses().get((model_id or "").lower()) or None


def merge_duplicate_models(data: dict) -> None:
    """Merge case and explicitly mapped publisher duplicates in place."""
    companies = data.setdefault("companies", {})
    groups: dict[str, list[tuple[str, dict]]] = {}
    for company_key, company in list(companies.items()):
        for model in company.get("models") or []:
            mid = model.get("id") or ""
            if "/" in mid:
                groups.setdefault(canonical_id(mid), []).append((company_key, model))
    for identity, items in groups.items():
        if len(items) < 2:
            continue
        def rank(item):
            mid = item[1].get("id") or ""
            return (mid == identity, bool(mid) and mid == mid.lower(), item[1].get("_added_from") == "openrouter")
        items.sort(key=rank, reverse=True)
        keep_company, kept = items[0]
        aliases = list(kept.get("aliases") or [])
        for _, other in items[1:]:
            for value in [other.get("id"), *(other.get("aliases") or [])]:
                if value and value != kept.get("id") and value not in aliases:
                    aliases.append(value)
            target_specs = kept.setdefault("architecture_specs", {})
            other_specs = other.get("architecture_specs") or {}
            for key, value in other_specs.items():
                if value is not None and (target_specs.get(key) in (None, "", "Check repo", "Open Source / Check Repo", "Unknown")):
                    target_specs[key] = value
            if kept.get("family") in (None, "unknown") and other.get("family") not in (None, "unknown"):
                kept["family"] = other["family"]
            benchmarks = kept.setdefault("benchmarks", [])
            bench_by_name = {b.get("benchmark_name"): b for b in benchmarks}
            for bench in other.get("benchmarks") or []:
                existing = bench_by_name.get(bench.get("benchmark_name"))
                if existing is None:
                    benchmarks.append(bench)
                    bench_by_name[bench.get("benchmark_name")] = bench
                else:
                    for key, value in bench.items():
                        if existing.get(key) is None and value is not None:
                            existing[key] = value
            pricing = kept.setdefault("pricing", [])
            price_by_provider = {p.get("provider"): p for p in pricing}
            for price in other.get("pricing") or []:
                existing = price_by_provider.get(price.get("provider"))
                if existing is None:
                    pricing.append(price)
                    price_by_provider[price.get("provider")] = price
                else:
                    for key, value in price.items():
                        if existing.get(key) is None and value is not None:
                            existing[key] = value
            evidence = bool(other_specs.get("num_hidden_layers") or (other_specs.get("source_url") and "openrouter.ai" not in other_specs.get("source_url", "")))
            if evidence:
                for key in ("disclosure", "confidence"):
                    if other.get(key):
                        kept[key] = other[key]
                if other_specs.get("disclosure"):
                    target_specs["disclosure"] = other_specs["disclosure"]
            for ck, company in companies.items():
                company["models"] = [m for m in (company.get("models") or []) if m is not other]
        kept["aliases"] = aliases
    for ck in list(companies):
        if not companies[ck].get("models"):
            del companies[ck]


def drop_foreign_aliases(data: dict) -> None:
    """Remove aliases that are another model's id: they lend it the wrong price and page."""
    models = [m for c in data["companies"].values() for m in c.get("models") or []]
    ids = {m["id"].lower() for m in models}
    for model in models:
        if model.get("aliases"):
            model["aliases"] = [a for a in model["aliases"] if a.lower() == model["id"].lower() or a.lower() not in ids]


def index_sources() -> dict[str, dict]:
    """Index the latest raw snapshots by the id each source publishes."""
    prices: dict[str, dict] = {}
    for r in load_latest_raw("openrouter"):
        hf_id = (r.get("raw") or {}).get("hugging_face_id")
        if hf_id and ":" not in r["id"]:
            prices.setdefault(hf_id.lower(), r)
    for r in load_latest_raw("openrouter"):
        prices[r["id"].lower()] = r

    leaderboard: dict[str, list[dict]] = {}
    for b in load_latest_raw("leaderboard"):
        leaderboard.setdefault((b.get("model_id") or "").lower(), []).append(_clean_bench(b))

    arena: dict[str, dict[str, dict]] = {}
    # Ascending dates, so an undated id ends up with its newest dated release.
    for b in sorted(load_latest_raw("arena"), key=lambda b: b["model_name"]):
        key = _model_key(b["model_name"])
        arena.setdefault(normalize_name(key), {})[b["benchmark_name"]] = _clean_bench(b)
    for b in load_latest_raw("arena"):
        arena.setdefault("=" + _model_key(b["model_name"]), {})[b["benchmark_name"]] = _clean_bench(b)
    return {"prices": prices, "leaderboard": leaderboard, "arena": arena}


def refresh_model(model: dict, sources: dict[str, dict]) -> None:
    """Update a model in place from live sources. Unchanged values keep their fetched_at."""
    ids = [i for i in [model.get("id"), *(model.get("aliases") or [])] if i and "/" in i]
    live = next((sources["prices"][i.lower()] for i in ids if i.lower() in sources["prices"]), None)
    if sources["prices"]:
        for row in model.get("pricing") or []:
            if row.get("provider") == "openrouter":
                if live:
                    row.pop("delisted", None)
                else:
                    row["delisted"] = True
    if live:
        _refresh_price(model, live)
        specs = model.setdefault("architecture_specs", {})
        if not specs.get("context_window") and live.get("context_window"):
            specs["context_window"] = live["context_window"]
        if model.get("_added_from") == "openrouter":
            _refresh_disclosure(model, live)

    # Curated models keep their hand-checked rows, except Arena scores typed in without a source.
    if not model.get("_added_from"):
        published = sources["arena"].get("=" + _model_key(model["id"])) or {}
        replaceable = {b["benchmark_name"] for b in model.get("benchmarks") or [] if b.get("source") in ("seed/manual", "lmarena-hf")}
        if replaceable & published.keys():
            model["benchmarks"] = [b for b in model["benchmarks"] if b["benchmark_name"] not in published] + list(published.values())
        return
    rows = list(model.get("benchmarks") or [])
    if sources["leaderboard"]:
        found = next((sources["leaderboard"][i.lower()] for i in ids if i.lower() in sources["leaderboard"]), [])
        if found:
            rows = [b for b in rows if b.get("source") != "hf-leaderboard"] + found
    if sources["arena"]:
        key = _model_key(model["id"])
        dated = normalize_name(key) != key
        found = sources["arena"].get("=" + key) or ({} if dated else sources["arena"].get(key, {}))
        # A board that failed to download is absent here; its old scores stay.
        fetched = {name for boards in sources["arena"].values() for name in boards}
        rows = [b for b in rows if b.get("source") != "lmarena-hf" or b["benchmark_name"] not in fetched]
        rows += found.values()

    def semantic(bs):
        return sorted((b.get("benchmark_name"), json.dumps({k: v for k, v in b.items() if k != "fetched_at"}, sort_keys=True)) for b in bs)

    if semantic(rows) != semantic(model.get("benchmarks") or []):
        model["benchmarks"] = rows


def _refresh_disclosure(model: dict, live: dict) -> None:
    """OpenRouter links the Hugging Face repo of every model with public weights."""
    specs = model["architecture_specs"]
    is_open = bool((live.get("raw") or {}).get("hugging_face_id") or specs.get("num_hidden_layers"))
    disclosure = "open_weight" if is_open else "closed_undisclosed"
    if is_open:
        license_id = _license_for_id((live.get("raw") or {}).get("hugging_face_id") or model.get("id"))
        if license_id:
            specs["license"] = license_id
        elif specs.get("license") in ("Check repo", "Open Source / Check Repo", "Unknown"):
            specs["license"] = None
    else:
        specs["license"] = "Proprietary (API)"
    if specs.get("disclosure") != disclosure:
        specs["disclosure"] = model["disclosure"] = disclosure
        model["confidence"] = compute_confidence(disclosure, specs)


def _refresh_price(model: dict, live: dict) -> None:
    p_in, p_out = live.get("pricing_prompt_per_m"), live.get("pricing_completion_per_m")
    p_read = live.get("cache_read_price_per_m")
    p_write = live.get("cache_write_price_per_m")
    if p_in is None and p_out is None and p_read is None and p_write is None:
        # Variable-price routers were once stored as negative prices.
        model["pricing"] = [p for p in model.get("pricing") or [] if (p.get("input_price_per_m") or 0) >= 0]
        return
    pricing = model.setdefault("pricing", [])
    row = next((p for p in pricing if p.get("provider") == "openrouter"), None)
    if row is None:
        row = {"provider": "openrouter"}
        pricing.append(row)
    values = {"input_price_per_m": p_in, "output_price_per_m": p_out, "cache_read_price_per_m": p_read, "cache_write_price_per_m": p_write}
    if any(row.get(k) != v for k, v in values.items()):
        row.update(values, fetched_at=live["fetched_at"])


def _clean_bench(b: dict) -> dict:
    cleaned = {
        "benchmark_name": b.get("benchmark_name"),
        "score": b.get("score"),
        "source": b.get("source"),
        "source_url": b.get("source_url"),
        "fetched_at": b.get("fetched_at") or now(),
    }
    for key in ("score_lower", "score_upper", "sample_count", "published_at", "source_revision", "cost_per_task_p50", "output_tokens_per_task_p50"):
        value = b.get(key)
        if value is not None:
            cleaned[key] = value
    return cleaned


def load_latest_raw(source: str) -> list[dict]:
    src_dir = DATA_RAW / source
    if not src_dir.exists():
        return []
    files = sorted(src_dir.glob("*.json"), reverse=True)
    return read_json(files[0]) if files else []


def load_normalized() -> dict:
    p = DATA_PROCESSED / date.today().isoformat() / "normalized.json"
    if not p.exists():
        # Fall back to the most recent normalized snapshot.
        roots = sorted([d for d in DATA_PROCESSED.iterdir() if d.is_dir()], reverse=True)
        for r in roots:
            cand = r / "normalized.json"
            if cand.exists():
                return read_json(cand)
        return {"matched": [], "new": [], "skipped": []}
    return read_json(p)


def _status(specs: dict, benchmarks: list[dict]) -> str:
    has_arch = specs.get("num_hidden_layers") or specs.get("params_total")
    if has_arch and benchmarks:
        return "complete"
    if has_arch:
        return "enriched"
    return "auto_added"


def _ensure_company(idx_data: dict, vendor_key: str, vendor_label: str) -> str:
    companies = idx_data.setdefault("companies", {})
    if vendor_key in companies:
        return vendor_key
    companies[vendor_key] = {
        "name": vendor_label,
        "image": "./images/all_models.png",
        "models": [],
    }
    return vendor_key


# ---------------------------------------------------------------------------
# Driver
# ---------------------------------------------------------------------------

def main() -> int:
    configure_logging()
    stats = RunStats(source="enrich")

    canonical = read_json(CANONICAL_PATH) if CANONICAL_PATH.exists() else {
        "schema_version": 1,
        "last_updated": now(),
        "sources": {},
        "families": ["dense", "moe", "hybrid_attention_ssm", "looped", "multimodal", "unknown"],
        "companies": {},
    }
    before = copy.deepcopy(canonical["companies"])
    merge_duplicate_models(canonical)
    drop_foreign_aliases(canonical)
    for company in canonical.get("companies", {}).values():
        for model in company.get("models") or []:
            specs = model.setdefault("architecture_specs", {})
            if specs.get("license") in ("Check repo", "Open Source / Check Repo", "Unknown"):
                specs["license"] = _license_for_id(model.get("id"))
            if model.get("_added_from") and (model.get("family") == "moe" or specs.get("num_local_experts")):
                specs.pop("params_active", None)
    new_candidates = load_normalized().get("new", [])

    log = __import__("logging").getLogger("pipeline")
    log.info("enrich: %d candidates to process", len(new_candidates))

    added = 0
    skipped_ghost = 0
    sources = index_sources()
    known_ids: set[str] = set()
    for company in canonical["companies"].values():
        for model in company.get("models") or []:
            known_ids.add(canonical_id(model.get("id") or ""))
            known_ids.update(canonical_id(i) for i in model.get("aliases") or [])
            refresh_model(model, sources)

    from concurrent.futures import ThreadPoolExecutor

    def process_cand(cand: dict) -> tuple[dict, NewModelDraft | None, Exception | None]:
        try:
            draft = build_draft(cand, canonical)
            return cand, draft, None
        except Exception as e:
            return cand, None, e

    with ThreadPoolExecutor(max_workers=20) as pool:
        results = list(pool.map(process_cand, new_candidates))

    for cand, draft, err in results:
        if err:
            stats.add_error(f"{cand.get('raw_id')}: {type(err).__name__}: {err}")
            continue
        if not draft:
            continue

        vendor_key = cand.get("vendor") or "unknown"
        model_id = draft.raw_id or f"{vendor_key}/{normalize_name(draft.name)}"
        if canonical_id(model_id) in known_ids:
            continue
        company = canonical["companies"].get(vendor_key) or {}
        vendor_label = company.get("name") or vendor_key.title()
        model = {
            "id": model_id,
            "name": draft.name,
            "family": draft.family,
            "disclosure": draft.disclosure,
            "confidence": compute_confidence(draft.disclosure, draft.specs, draft.specs.get("source_url")),
            "status": "auto_added",
            "aliases": list(dict.fromkeys(a for a in (draft.raw_id, cand.get("hugging_face_id"), draft.name) if a)),
            "features": {"Developer": vendor_label},
            "architecture_specs": draft.specs,
            "benchmarks": [],
            "pricing": [],
            "why": f"Auto-added by ingestion pipeline from {draft.source}.",
            "_added_at": now(),
            "_added_from": draft.source,
        }
        refresh_model(model, sources)
        model["status"] = _status(draft.specs, model["benchmarks"])

        has_arch = draft.disclosure == "open_weight" and (
            draft.specs.get("num_hidden_layers") or draft.specs.get("params_total")
        )
        if not (has_arch or model["pricing"] or model["benchmarks"]):
            skipped_ghost += 1
            continue

        ck = _ensure_company(canonical, vendor_key, vendor_label)
        canonical["companies"][ck]["models"].append(model)
        known_ids.add(canonical_id(model_id))
        added += 1

    # Leave the file untouched when nothing changed, so a quiet run needs no commit or deploy.
    if canonical["companies"] != before:
        canonical["last_updated"] = now()
        write_json(CANONICAL_PATH, canonical)
    else:
        log.info("enrich: no data changes")

    log.info("enrich: added %d new models to canonical dataset", added)
    stats.new_models_found = added
    write_run(stats)
    return 1 if stats.errors else 0


if __name__ == "__main__":
    raise SystemExit(main())
