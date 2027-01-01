import sys
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch
sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from pipeline.fetchers import arena
from pipeline.fetchers import openrouter

def test_fetch_preserves_zero_and_fallback_scores():
    rows = [
        {
            "model_name": "model_zero",
            "rating": 0,
            "score": 100,
            "elo": 200,
        },
        {
            "model_name": "model_score",
            "rating": None,
            "score": 100,
            "elo": 200,
        },
        {
            "model_name": "model_elo",
            "rating": None,
            "score": None,
            "elo": 200,
        },
        {
            "model_name": "model_none",
            "rating": None,
            "score": None,
            "elo": None,
        },
    ]

    mock_df = SimpleNamespace(
        iterrows=lambda: enumerate(rows)
    )
    mock_pandas = SimpleNamespace(
        read_parquet=lambda _: mock_df
    )

    with (
        patch.object(arena, "CONFIGS", ["text"]),
        patch.object(arena, "http_get", return_value=b"fake parquet"),
        patch.dict(sys.modules, {"pandas": mock_pandas}),
    ):
        records = arena.fetch()

    scores = {
        record["model_name"]: record["score"]
        for record in records
    }

    assert scores == {
        "model_zero": 0.0,
        "model_score": 100.0,
        "model_elo": 200.0,
    }
    assert "model_none" not in scores

if __name__ == "__main__":
    test_fetch_preserves_zero_and_fallback_scores()
    print("All Arena regression tests passed!")


class TestArenaContract(unittest.TestCase):
    def test_revision_categories_bounds_counts_and_nan_omission(self):
        rows = [
            {"model_name": "Qwen/K3", "rating": 1200, "rating_lower": 1190, "rating_upper": 1210,
             "vote_count": 45, "category": "overall", "leaderboard_publish_date": "2026-12-01"},
            {"model_name": "Qwen/K3", "rating": 1100, "rating_lower": float("nan"),
             "rating_upper": 1110, "vote_count": 20, "category": "coding", "leaderboard_publish_date": None},
        ]
        pandas = SimpleNamespace(read_parquet=lambda _: SimpleNamespace(iterrows=lambda: enumerate(rows)))
        with (patch.object(arena, "CONFIGS", ["text"]),
              patch.object(arena, "http_get", return_value=b"fixture"),
              patch.object(arena, "fetch_json", return_value={"sha": "abc123"}),
              patch.dict(sys.modules, {"pandas": pandas})):
            records = arena.fetch()
        self.assertEqual([r["benchmark_name"] for r in records], ["Arena-ELO", "Arena-ELO-Coding"])
        self.assertEqual(records[0]["sample_count"], 45)
        self.assertEqual(records[0]["published_at"], "2026-12-01")
        self.assertEqual(records[0]["source_revision"], "abc123")
        self.assertIn("/resolve/abc123/text/", records[0]["source_url"])
        self.assertNotIn("score_lower", records[1])
        self.assertNotIn("published_at", records[1])

    def test_agent_fields_and_fallback_revision(self):
        rows = [{"model_name": "agent/model", "score": 0.2, "score_ci_lower": 0.1,
                 "score_ci_upper": 0.3, "observation_count": 100, "session_count": 25,
                 "category": "overall", "cost_per_task_p50": 0.04,
                 "output_tokens_per_task_p50": 700, "leaderboard_publish_date": "2026-11-30"}]
        pandas = SimpleNamespace(read_parquet=lambda _: SimpleNamespace(iterrows=lambda: enumerate(rows)))
        urls = []
        with (patch.object(arena, "CONFIGS", ["agent"]),
              patch.object(arena, "http_get", side_effect=lambda url: urls.append(url) or b"fixture"),
              patch.object(arena, "fetch_json", side_effect=RuntimeError("fixture failure")),
              patch.dict(sys.modules, {"pandas": pandas})):
            record = arena.fetch()[0]
        self.assertNotIn("source_revision", record)
        self.assertIn("/resolve/main/agent/", urls[0])
        self.assertEqual(record["sample_count"], 25)
        self.assertEqual(record["score_lower"], 0.1)
        self.assertEqual(record["cost_per_task_p50"], 0.04)


class TestOpenRouterContract(unittest.TestCase):
    def test_cache_prices_and_text_output_filter(self):
        record = openrouter.normalize({"id": "org/text", "architecture": {"output_modalities": ["text"]},
                                      "pricing": {"input_cache_read": "0.0000002", "input_cache_write": "0.0000004"}}, "now")
        self.assertEqual(record["cache_read_price_per_m"], 0.2)
        self.assertEqual(record["cache_write_price_per_m"], 0.4)
        models = [{"id": "org/text", "architecture": {"output_modalities": ["text"]}},
                  {"id": "org/image", "architecture": {"output_modalities": ["image"]}},
                  {"id": "org/unknown", "architecture": {}}]
        with patch.object(openrouter, "fetch_json", return_value={"data": models}):
            self.assertEqual([r["id"] for r in openrouter.fetch()], ["org/text"])
