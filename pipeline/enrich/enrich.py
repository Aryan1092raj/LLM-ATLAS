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
from resolve.normalize import normalize_name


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
    
    active = total  # dense default; MoE handled below.
    num_experts = (config.get("num_local_experts") or config.get("num_experts") or config.get("n_routed_experts"))
    
    if num_experts:
        # Do not estimate total parameters from expert activation counts.
        # Without a reliable total, preserve the missing value as None.
        total = config.get("num_parameters")
        if total is None:
            total = config.get("n_params")
        active_params = (config.get("num_experts_per_tok", 2)*config.get("expert_hidden_size", 0)*8)
        active = active_params if active_params else None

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
        "license": config.get("license") or "Check repo",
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


OPEN_WEIGHT_VENDORS = {
    "meta", "meta-llama", "qwen", "mistral", "mistralai", "deepseek", "deepseek-ai",
    "google-open", "falcon", "tiiuae", "nanbeige", "microsoft",
    "01-ai", "nousresearch", "allenai", "bytedance", "bigcode", "stability", "rwkv"
}

OPEN_WEIGHT_KEYWORDS = [
    "llama", "qwen", "mistral", "mixtral", "deepseek", "gemma", "falcon",
    "phi-", "phi3", "phi4", "yi-", "starcoder", "hermes", "nanbeige", "rwkv", "mamba", "vicuna"
]

CLOSED_OVERRIDE_KEYWORDS = ["gpt-", "claude-", "gemini-1", "gemini-2", "o1-", "o3-", "glm-"]


def compute_confidence(disclosure: str, specs: dict, source_url: str | None = None) -> str:
    if disclosure == "open_weight" and (specs.get("num_hidden_layers") or specs.get("params_total")):
        return "verified"
    url = source_url or specs.get("source_url") or ""
    if url and "openrouter.ai" not in url:
        return "reported"
    return "undisclosed"


def is_open_weight_model(raw_id: str, name: str, vendor: str) -> bool:
    rid = (raw_id or "").lower()
    nm = (name or "").lower()
    v = (vendor or "").lower()
    if any(c in rid or c in nm for c in CLOSED_OVERRIDE_KEYWORDS) and not any(k in rid or k in nm for k in ("llama", "gemma", "qwen", "deepseek", "mistral")):
        return False
    return v in OPEN_WEIGHT_VENDORS or any(k in rid or k in nm for k in OPEN_WEIGHT_KEYWORDS)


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
    elif candidate.get("hugging_face_id") or (
        candidate["source"] != "openrouter" and is_open_weight_model(raw_id, name, vendor)
    ):
        specs = {
            "disclosure": "open_weight",
            "context_window": None,
            "license": "Open Source / Check Repo",
            "fetched_at": fetched_at,
        }
        disclosure = "open_weight"
    else:
        specs = {
            "disclosure": "closed_undisclosed",
            "context_window": None,
            "license": "Proprietary (API)" if "openrouter" in candidate["source"] else "Unknown",
            "fetched_at": fetched_at,
        }
        disclosure = "closed_undisclosed"

    family = classify_family(name, config, candidate)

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

    # Curated benchmarks are hand-checked; only pipeline-added models are refreshed.
    if not model.get("_added_from"):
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

    def scores(bs):
        return sorted((b["benchmark_name"], b["score"]) for b in bs)

    if scores(rows) != scores(model.get("benchmarks") or []):
        model["benchmarks"] = rows


def _refresh_disclosure(model: dict, live: dict) -> None:
    """OpenRouter links the Hugging Face repo of every model with public weights."""
    specs = model["architecture_specs"]
    is_open = bool((live.get("raw") or {}).get("hugging_face_id") or specs.get("num_hidden_layers"))
    disclosure = "open_weight" if is_open else "closed_undisclosed"
    if specs.get("disclosure") == disclosure:
        return
    specs["disclosure"] = model["disclosure"] = disclosure
    specs["license"] = "Open Source / Check Repo" if is_open else "Proprietary (API)"
    model["confidence"] = compute_confidence(disclosure, specs)


def _refresh_price(model: dict, live: dict) -> None:
    p_in, p_out = live.get("pricing_prompt_per_m"), live.get("pricing_completion_per_m")
    if p_in is None and p_out is None:
        # Variable-price routers were once stored as negative prices.
        model["pricing"] = [p for p in model.get("pricing") or [] if (p.get("input_price_per_m") or 0) >= 0]
        return
    pricing = model.setdefault("pricing", [])
    row = next((p for p in pricing if p.get("provider") == "openrouter"), None)
    if row is None:
        row = {"provider": "openrouter"}
        pricing.append(row)
    if (row.get("input_price_per_m"), row.get("output_price_per_m")) != (p_in, p_out):
        row.update(input_price_per_m=p_in, output_price_per_m=p_out, fetched_at=live["fetched_at"])


def _clean_bench(b: dict) -> dict:
    return {
        "benchmark_name": b.get("benchmark_name"),
        "score": b.get("score"),
        "source": b.get("source"),
        "source_url": b.get("source_url"),
        "fetched_at": b.get("fetched_at") or now(),
    }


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
    new_candidates = load_normalized().get("new", [])

    log = __import__("logging").getLogger("pipeline")
    log.info("enrich: %d candidates to process", len(new_candidates))

    added = 0
    skipped_ghost = 0
    before = copy.deepcopy(canonical["companies"])
    sources = index_sources()
    known_ids: set[str] = set()
    for company in canonical["companies"].values():
        for model in company.get("models") or []:
            known_ids.add((model.get("id") or "").lower())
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
        if model_id.lower() in known_ids:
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
        known_ids.add(model_id.lower())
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
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
