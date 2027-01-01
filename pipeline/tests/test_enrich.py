import unittest
import copy
import tempfile
from unittest.mock import patch
from pipeline.enrich.enrich import (extract_specs, classify_family, is_open_weight_model,
                                   compute_confidence, refresh_model, _clean_bench,
                                   _refresh_price, merge_duplicate_models, build_draft, _hf_licenses)


class TestEnrich(unittest.TestCase):
    def test_extract_specs_gqa(self):
        config = {
            "model_type": "llama",
            "num_hidden_layers": 32,
            "hidden_size": 4096,
            "num_attention_heads": 32,
            "num_key_value_heads": 8,
            "max_position_embeddings": 131072,
            "rope_theta": 500000.0,
            "vocab_size": 128256,
        }
        specs = extract_specs(config, "2026-07-30")
        self.assertEqual(specs["attention_type"], "GQA")
        self.assertEqual(specs["num_attention_heads"], 32)
        self.assertEqual(specs["num_key_value_heads"], 8)

    def test_extract_specs_moe(self):
        config = {
            "model_type": "deepseek",
            "num_hidden_layers": 61,
            "num_local_experts": 256,
            "num_experts_per_tok": 8,
        }
        specs = extract_specs(config, "2026-07-30")
        self.assertEqual(specs["num_local_experts"], 256)
        self.assertEqual(specs["attention_type"], "MLA")
        self.assertIsNone(specs["params_total"])
        self.assertIsNone(specs["params_active"])

    def test_classify_family(self):
        self.assertEqual(classify_family("Mixtral-8x7B", {"num_local_experts": 8}, None), "moe")
        self.assertEqual(classify_family("Falcon3-Mamba-7B", {"model_type": "mamba"}, None), "hybrid_attention_ssm")
        self.assertEqual(classify_family("Llama-3.1-8B", {"model_type": "llama"}, None), "dense")
        self.assertEqual(classify_family("Qwen3.8 35B A3B", {"model_type": "qwen4_moe"}, None), "moe")
        self.assertEqual(classify_family("GPT-6.3 Astra", None, None), "unknown")
        self.assertEqual(classify_family("New Open Model", {"model_type": "never_seen"}, None), "unknown")

    def test_refresh_marks_delisted_prices(self):
        live = {"id": "a/b", "pricing_prompt_per_m": 1, "pricing_completion_per_m": 2, "fetched_at": "x"}
        model = {"id": "a/b", "pricing": [{"provider": "openrouter", "input_price_per_m": 1, "output_price_per_m": 2}]}
        refresh_model(model, {"prices": {"c/d": live}, "leaderboard": {}, "arena": {}})
        self.assertTrue(model["pricing"][0]["delisted"])
        refresh_model(model, {"prices": {}, "leaderboard": {}, "arena": {}})
        self.assertTrue(model["pricing"][0]["delisted"])
        refresh_model(model, {"prices": {"a/b": live}, "leaderboard": {}, "arena": {}})
        self.assertNotIn("delisted", model["pricing"][0])

    def test_compute_confidence(self):
        self.assertEqual(compute_confidence("open_weight", {"num_hidden_layers": 32}), "verified")
        self.assertEqual(compute_confidence("closed_undisclosed", {}, "https://openai.com/index/gpt-4o"), "reported")
        self.assertEqual(compute_confidence("closed_undisclosed", {}, "https://openrouter.ai/models/gpt-4o"), "undisclosed")

    def test_moe_active_parameters_only_from_config(self):
        inferred = extract_specs({"num_local_experts": 8, "num_experts_per_tok": 2, "expert_hidden_size": 4096}, "now")
        supplied = extract_specs({"num_local_experts": 8, "params_active": 123}, "now")
        self.assertIsNone(inferred["params_active"])
        self.assertEqual(supplied["params_active"], 123)

    def test_arena_fields_are_cleaned_and_refresh_on_bounds(self):
        row = {"benchmark_name": "Arena-ELO", "score": 1200, "score_lower": 1190,
               "score_upper": 1210, "sample_count": 40, "published_at": "2026-12-01",
               "source_revision": "abc", "source_url": "parquet", "source": "lmarena-hf", "fetched_at": "old"}
        self.assertEqual(_clean_bench(row)["sample_count"], 40)
        model = {"id": "acme/model", "_added_from": "openrouter", "benchmarks": [dict(row)]}
        changed = dict(row, score_lower=1180, fetched_at="new")
        refresh_model(model, {"prices": {}, "leaderboard": {}, "arena": {"=model": {"Arena-ELO": changed}}})
        self.assertEqual(model["benchmarks"][0]["score_lower"], 1180)
        self.assertEqual(model["benchmarks"][0]["fetched_at"], "new")

    def test_quiet_refresh_keeps_fetched_at_unchanged(self):
        row = {"benchmark_name": "Arena-ELO", "score": 2, "source": "lmarena-hf", "source_url": "url", "fetched_at": "old"}
        model = {"id": "acme/model", "_added_from": "openrouter", "benchmarks": [row]}
        before = copy.deepcopy(model)
        live = dict(row, fetched_at="new")
        refresh_model(model, {"prices": {}, "leaderboard": {}, "arena": {"=model": {"Arena-ELO": live}}})
        self.assertEqual(model, before)

    def test_cache_price_refresh(self):
        model = {"id": "acme/model", "pricing": [{"provider": "openrouter"}]}
        _refresh_price(model, {"cache_read_price_per_m": 0.1, "cache_write_price_per_m": 0.2, "fetched_at": "now"})
        self.assertEqual(model["pricing"][0]["cache_read_price_per_m"], 0.1)
        self.assertEqual(model["pricing"][0]["cache_write_price_per_m"], 0.2)

    def test_merge_is_lossless_and_idempotent(self):
        data = {"companies": {
            "moon": {"models": [{"id": "moonshotai/Kimi-K3", "family": "unknown", "aliases": ["kimi"],
                                   "architecture_specs": {"license": None}, "benchmarks": [{"benchmark_name": "B", "score": 1}], "pricing": []}]},
            "other": {"models": [{"id": "moonshotai/kimi-k3", "family": "moe", "aliases": ["alt"],
                                    "architecture_specs": {"num_hidden_layers": 48, "license": "apache-2.0", "source_url": "https://huggingface.co/x"},
                                    "benchmarks": [{"benchmark_name": "C", "score": 2}],
                                    "pricing": [{"provider": "openrouter", "input_price_per_m": 1}]}]},
            "zai-org": {"models": [{"id": "zai-org/glm-4.5"}]},
            "z-ai": {"models": [{"id": "z-ai/glm-4.5"}]},
        }}
        merge_duplicate_models(data)
        models = [m for c in data["companies"].values() for m in c["models"]]
        self.assertEqual(len(models), 2)
        kimi = next(m for m in models if "kimi-k3" in m["id"].lower())
        self.assertEqual(kimi["id"], "moonshotai/kimi-k3")
        self.assertEqual(kimi["family"], "moe")
        self.assertEqual({b["benchmark_name"] for b in kimi["benchmarks"]}, {"B", "C"})
        self.assertIn("moonshotai/Kimi-K3", kimi["aliases"])
        once = copy.deepcopy(data)
        merge_duplicate_models(data)
        self.assertEqual(data, once)

    def test_disclosure_requires_source_evidence_and_license_tag(self):
        candidate = {"raw_id": "vendor/likely-open", "name": "Likely Open", "vendor": "vendor", "source": "openrouter"}
        with patch("pipeline.enrich.enrich.fetch_hf_config", return_value=None), patch("pipeline.enrich.enrich.load_latest_raw", return_value=[]):
            draft = build_draft(candidate, {})
        self.assertEqual(draft.disclosure, "closed_undisclosed")
        candidate["source"] = "huggingface"
        _hf_licenses.cache_clear()
        self.addCleanup(_hf_licenses.cache_clear)
        with patch("pipeline.enrich.enrich.fetch_hf_config", return_value=None), patch("pipeline.enrich.enrich.load_latest_raw", return_value=[{"id": "vendor/likely-open", "tags": ["license:apache-2.0"]}]):
            draft = build_draft(candidate, {})
        self.assertEqual(draft.disclosure, "open_weight")
        self.assertEqual(draft.specs["license"], "apache-2.0")

    def test_main_quiet_run_does_not_write_canonical(self):
        from pipeline.enrich import enrich
        data = {"companies": {"vendor": {"name": "Vendor", "models": [{"id": "vendor/model", "architecture_specs": {}, "benchmarks": [], "pricing": []}]}}}
        with tempfile.NamedTemporaryFile() as path, \
             patch.object(enrich, "CANONICAL_PATH", __import__("pathlib").Path(path.name)), \
             patch.object(enrich, "read_json", return_value=copy.deepcopy(data)), \
             patch.object(enrich, "load_normalized", return_value={"new": []}), \
             patch.object(enrich, "index_sources", return_value={"prices": {}, "leaderboard": {}, "arena": {}}), \
             patch.object(enrich, "write_json") as write_json, \
             patch.object(enrich, "write_run"), \
             patch.object(enrich, "configure_logging"):
            enrich.main()
        write_json.assert_not_called()


if __name__ == "__main__":
    unittest.main()
