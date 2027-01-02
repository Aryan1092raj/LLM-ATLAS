"""
Writes public/measurements.json: OpenRouter price history, Amazon Bedrock list
prices, energy and speed results from the ML.ENERGY benchmark, and the USD to
INR reference rate.

Reads public/data.json and never changes it. A source that fails keeps its last
good section.
"""
from __future__ import annotations

import re

from lib import CANONICAL_PATH, ROOT, configure_logging, fetch_json, log, now, read_json, write_json

OUT_PATH = ROOT / "public" / "measurements.json"
CLIENT = "data-fetcher/1.0"
# Rows fetched before this include typed-in prices, and some are still in data.json.
HISTORY_START = "2026-12-23"

BEDROCK_URL = "https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/AmazonBedrock/current/us-east-1/index.json"
# Discounted or special tiers. Only the standard on-demand price is comparable.
BEDROCK_SKIP = re.compile(r"batch|flex|priority|global|cache|long|latency|custom", re.I)

ENERGY_URL = "https://ml.energy/leaderboard/data/tasks/lm-arena-chat.json"
ENERGY_GPU = "B200"
MAX_TOKEN_GAP_MS = 50

FX_URL = "https://api.frankfurter.dev/v1/latest?base=USD&symbols=INR"


def all_models(data: dict) -> list[dict]:
    return [m for c in data["companies"].values() for m in c["models"]]


def name_key(name: str) -> str:
    """'meta-llama/Llama-3.1-8B-Instruct' and 'Llama 3.1 8B' give the same key."""
    plain = re.sub(r"[^a-z0-9.]", "", name.split("/")[-1].split(": ")[-1].lower())
    return re.sub(r"(instruct|it|chat)$", "", plain)


def match_ids(names, models: list[dict]) -> dict[str, str]:
    """Map outside names to our ids. A name that fits several models is left out."""
    index: dict[str, set[str]] = {}
    for m in models:
        for name in (m["id"], m["name"]):
            index.setdefault(name_key(name), set()).add(m["id"])
    found = {name: index.get(name_key(name), set()) for name in names}
    return {name: next(iter(ids)) for name, ids in found.items() if len(ids) == 1}


def update_history(history: dict, models: list[dict]) -> dict:
    """Add a [date, input, output] point for each model whose OpenRouter price changed."""
    for m in models:
        row = next((p for p in m.get("pricing") or [] if p.get("provider") == "openrouter"), None)
        if not row or row.get("delisted") or not row.get("fetched_at"):
            continue
        day, price = row["fetched_at"][:10], [row.get("input_price_per_m"), row.get("output_price_per_m")]
        if None in price or day < HISTORY_START:
            continue
        points = history.setdefault(m["id"], [])
        if points and (day < points[-1][0] or points[-1][1:] == price):
            continue
        if points and points[-1][0] == day:
            points.pop()
            if points and points[-1][1:] == price:
                continue
        points.append([day, *price])
    return history


def parse_bedrock(offer: dict, models: list[dict]) -> dict:
    prices: dict[str, dict[str, set[float]]] = {}
    for sku, product in offer["products"].items():
        a = product["attributes"]
        side = {"input tokens": "input", "output tokens": "output"}.get((a.get("inferenceType") or "").lower())
        if not side or not a.get("model") or a.get("service_tier") not in (None, "standard") or BEDROCK_SKIP.search(a["usagetype"]):
            continue
        for term in offer["terms"]["OnDemand"].get(sku, {}).values():
            for d in term["priceDimensions"].values():
                scale = {"1K tokens": 1000, "1M tokens": 1}.get(d["unit"])
                if scale:
                    price = round(float(d["pricePerUnit"]["USD"]) * scale, 6)
                    prices.setdefault(a["model"], {}).setdefault(side, set()).add(price)
    # Two different standard prices for one name: we cannot tell which applies.
    clear = {n: p for n, p in prices.items() if len(p.get("input", ())) == 1 and len(p.get("output", ())) == 1}
    return {
        model_id: {"name": name, "input_price_per_m": min(clear[name]["input"]), "output_price_per_m": min(clear[name]["output"])}
        for name, model_id in match_ids(clear, models).items()
    }


def parse_energy(task: dict, models: list[dict]) -> dict:
    """Per model, the run that used the least energy while each user still got 20 tokens a second."""
    runs = [c for c in task["configurations"] if c["gpu_model"] == ENERGY_GPU and c["median_itl_ms"] <= MAX_TOKEN_GAP_MS]
    ids = match_ids({re.sub(r"-FP8$", "", c["model_id"]) for c in runs}, models)
    best: dict[str, dict] = {}
    for c in runs:
        model_id = ids.get(re.sub(r"-FP8$", "", c["model_id"]))
        if model_id and (model_id not in best or c["energy_per_token_joules"] < best[model_id]["joules_per_token"]):
            best[model_id] = {
                "name": c["model_id"],
                "joules_per_token": round(c["energy_per_token_joules"], 4),
                "median_token_gap_ms": round(c["median_itl_ms"], 1),
                "gpus": c["num_gpus"],
                "gpu_model": c["gpu_model"],
                "concurrent_requests": c["max_num_seqs"],
                "precision": c["weight_precision"],
            }
    return best


def parse_fx(reply: dict) -> dict:
    rate = reply["rates"]["INR"]
    if reply["base"] != "USD" or not 40 < rate < 250:
        raise ValueError(f"implausible USD to INR rate: {reply}")
    return {"usd_inr": rate, "date": reply["date"], "source_url": "https://frankfurter.dev"}


def main() -> int:
    configure_logging()
    models = all_models(read_json(CANONICAL_PATH))
    out = read_json(OUT_PATH) if OUT_PATH.exists() else {}
    out["price_history"] = update_history(out.get("price_history", {}), models)
    rc = 0
    sources = [
        ("bedrock", BEDROCK_URL, parse_bedrock, {"region": "us-east-1", "source_url": "https://aws.amazon.com/bedrock/pricing/"}),
        ("energy", ENERGY_URL, parse_energy, {"source_url": "https://ml.energy/leaderboard", "license": "Apache-2.0"}),
    ]
    for key, url, parse, info in sources:
        try:
            found = parse(fetch_json(url, use_cache=False, user_agent=CLIENT), models)
            if not found:
                raise ValueError("no models matched")
            earlier = len(out.get(key, {}).get("models", {}))
            if len(found) < earlier / 2:
                raise ValueError(f"only {len(found)} models matched, {earlier} last time")
            out[key] = {**info, "fetched_at": now(), "models": found}
            log.info("%s: %d models", key, len(found))
        except Exception as e:
            log.error("%s kept its last data: %s", key, e)
            rc = 1
    try:
        out["fx"] = parse_fx(fetch_json(FX_URL, use_cache=False, user_agent=CLIENT))
    except Exception as e:
        log.error("fx kept its last data: %s", e)
        rc = 1
    write_json(OUT_PATH, out)
    return rc


if __name__ == "__main__":
    raise SystemExit(main())
