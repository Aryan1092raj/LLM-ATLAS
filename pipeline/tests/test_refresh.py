import copy
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from enrich.enrich import drop_foreign_aliases, refresh_model
from lib import RunStats
from normalize import CanonicalIndex, process_source


def openrouter(model_id, **extra):
    return {"id": model_id, "name": model_id.split("/")[-1], **extra}


class TestMatching(unittest.TestCase):
    def classify(self, source, records, ids=()):
        idx = CanonicalIndex()
        idx.ids.update(ids)
        return process_source(source, records, idx, RunStats(source="test"))

    def test_new_version_is_not_matched_to_old_one(self):
        out = self.classify(
            "openrouter",
            [openrouter("anthropic/claude-opus-5.6"), openrouter("anthropic/claude-opus-4.6")],
            ids=["anthropic/claude-opus-4.6"],
        )
        self.assertEqual([r["raw_id"] for r in out["new"]], ["anthropic/claude-opus-5.6"])
        self.assertEqual([r["raw_id"] for r in out["matched"]], ["anthropic/claude-opus-4.6"])

    def test_openrouter_variants_are_skipped(self):
        out = self.classify("openrouter", [openrouter("openai/gpt-6:batch"), openrouter("~openai/gpt-latest")])
        self.assertEqual(len(out["skipped"]), 2)

    def test_rarely_downloaded_huggingface_models_are_skipped(self):
        out = self.classify("huggingface", [
            openrouter("someone/finetune", downloads=12),
            openrouter("Qwen/Qwen9", downloads=500_000),
        ])
        self.assertEqual([r["raw_id"] for r in out["new"]], ["Qwen/Qwen9"])


class TestRefresh(unittest.TestCase):
    def setUp(self):
        self.model = {
            "id": "acme/one",
            "pricing": [{"provider": "openrouter", "input_price_per_m": 1, "output_price_per_m": 2, "fetched_at": "old"}],
            "architecture_specs": {"context_window": None},
            "benchmarks": [],
        }

    def sources(self, price_in):
        live = {"pricing_prompt_per_m": price_in, "pricing_completion_per_m": 2, "context_window": 9, "fetched_at": "new"}
        return {"prices": {"acme/one": live}, "leaderboard": {}, "arena": {}}

    def test_price_and_missing_context_are_updated(self):
        refresh_model(self.model, self.sources(5))
        self.assertEqual(self.model["pricing"][0]["input_price_per_m"], 5)
        self.assertEqual(self.model["architecture_specs"]["context_window"], 9)

    def test_open_weights_follow_the_hugging_face_link(self):
        self.model["_added_from"] = "openrouter"
        self.model["architecture_specs"]["disclosure"] = "open_weight"
        sources = self.sources(1)
        refresh_model(self.model, sources)
        self.assertEqual(self.model["disclosure"], "closed_undisclosed")
        sources["prices"]["acme/one"]["raw"] = {"hugging_face_id": "acme/One"}
        refresh_model(self.model, sources)
        self.assertEqual(self.model["architecture_specs"]["disclosure"], "open_weight")

    def test_negative_router_price_is_removed(self):
        self.model["pricing"][0]["input_price_per_m"] = -1_000_000
        sources = self.sources(None)
        sources["prices"]["acme/one"]["pricing_completion_per_m"] = None
        refresh_model(self.model, sources)
        self.assertEqual(self.model["pricing"], [])

    def test_second_refresh_changes_nothing(self):
        refresh_model(self.model, self.sources(1))
        before = copy.deepcopy(self.model)
        refresh_model(self.model, self.sources(1))
        self.assertEqual(self.model, before)

    def test_scores_from_a_failed_arena_board_are_kept(self):
        def row(name, score):
            return {"benchmark_name": name, "score": score, "source": "lmarena-hf"}

        self.model["_added_from"] = "openrouter"
        self.model["benchmarks"] = [row("Arena-ELO", 1), row("Arena-ELO-Webdev", 2)]
        sources = {"prices": {}, "leaderboard": {}, "arena": {"=one": {"Arena-ELO": row("Arena-ELO", 3)}}}
        refresh_model(self.model, sources)
        self.assertEqual({b["benchmark_name"]: b["score"] for b in self.model["benchmarks"]},
                         {"Arena-ELO": 3, "Arena-ELO-Webdev": 2})

    def test_typed_arena_score_gives_way_to_the_published_one(self):
        self.model.pop("_added_from", None)
        self.model["benchmarks"] = [{"benchmark_name": "Arena-ELO", "score": 1, "source": "seed/manual"},
                                    {"benchmark_name": "MATH", "score": 2, "source": "paper"}]
        fresh = {"benchmark_name": "Arena-ELO", "score": 3, "source": "lmarena-hf"}
        refresh_model(self.model, {"prices": {}, "leaderboard": {}, "arena": {"=one": {"Arena-ELO": fresh}}})
        self.assertEqual({b["benchmark_name"]: b["score"] for b in self.model["benchmarks"]}, {"MATH": 2, "Arena-ELO": 3})

    def test_alias_that_is_another_model_is_dropped(self):
        data = {"companies": {"a": {"models": [{"id": "a/old", "aliases": ["old", "A/new"]}, {"id": "a/new", "aliases": ["a/new"]}]}}}
        drop_foreign_aliases(data)
        self.assertEqual([m["aliases"] for m in data["companies"]["a"]["models"]], [["old"], ["a/new"]])

    def test_missing_sources_keep_old_values(self):
        before = copy.deepcopy(self.model)
        refresh_model(self.model, {"prices": {}, "leaderboard": {}, "arena": {}})
        self.assertEqual(self.model, before)

    def test_arena_url_revision_count_and_date_changes_refresh(self):
        old = {"benchmark_name": "Arena-ELO", "score": 1, "source": "lmarena-hf", "source_url": "old-url",
               "source_revision": "old", "sample_count": 10, "published_at": "2026-01-01", "fetched_at": "old"}
        self.model["_added_from"] = "openrouter"
        self.model["benchmarks"] = [old]
        fresh = dict(old, source_url="new-url", source_revision="new", sample_count=11, published_at="2026-02-01", fetched_at="new")
        refresh_model(self.model, {"prices": {}, "leaderboard": {}, "arena": {"=one": {"Arena-ELO": fresh}}})
        self.assertEqual(self.model["benchmarks"][0]["source_revision"], "new")
        self.assertEqual(self.model["benchmarks"][0]["sample_count"], 11)


if __name__ == "__main__":
    unittest.main()
