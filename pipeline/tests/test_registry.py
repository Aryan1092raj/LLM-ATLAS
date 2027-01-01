import json
import sys
import tempfile
import unittest
from datetime import date
from pathlib import Path
from unittest.mock import Mock, patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import registry

TODAY = date(2027, 1, 1)


def hf(model_id, downloads=100, **extra):
    return registry.parse_huggingface(
        {"id": model_id, "pipeline_tag": "text-generation", "downloads": downloads, "likes": 1, **extra})


def openrouter(model_id, hf_id=None, outputs=("text",)):
    return registry.parse_openrouter(
        {"id": model_id, "hugging_face_id": hf_id, "architecture": {"output_modalities": list(outputs)}})


def atlas(*models):
    return {"companies": {"acme": {"models": [{"id": i, "aliases": list(a)} for i, a in models]}}}


def build(canonical=None, **records):
    models = registry.build(records, canonical or atlas(), TODAY)
    return {m["id"]: m for m in models}


class TestParse(unittest.TestCase):
    def test_huggingface_fields(self):
        record = hf("acme/One-GGUF", author="acme", createdAt="2026-04-01T10:00:00.000Z",
                    tags=["gguf", "license:apache-2.0"],
                    baseModels={"relation": "quantized", "models": [{"id": "acme/One"}]})
        self.assertEqual(record, {
            "id": "acme/One-GGUF", "publisher": "acme", "task": "text-generation", "downloads": 100, "likes": 1,
            "created_at": "2026-04-01", "license": "apache-2.0", "base_model": "acme/One", "relation": "quantized",
        })

    def test_unknown_huggingface_values_are_omitted(self):
        record = hf("acme/One", createdAt="2022-03-02T23:29:04.000Z", baseModels=None)
        self.assertEqual(set(record), {"id", "publisher", "task", "downloads", "likes"})

    def test_private_and_unused_huggingface_records_are_skipped(self):
        self.assertIsNone(hf("acme/One", private=True))
        self.assertIsNone(hf("acme/One", downloads=49, likes=4))
        self.assertIsNotNone(hf("acme/One", downloads=49, likes=5))
        self.assertIsNotNone(hf("acme/One", downloads=50, likes=0))

    def test_openrouter_variants_and_routers_are_skipped(self):
        for model_id in ("acme/one:free", "~acme/latest", "openrouter/auto"):
            self.assertIsNone(openrouter(model_id))

    def test_openrouter_tasks(self):
        self.assertEqual(openrouter("acme/one")["task"], "text-generation")
        self.assertEqual(openrouter("acme/one", outputs=["embeddings"])["task"], "feature-extraction")
        self.assertEqual(openrouter("acme/one", outputs=["image", "text"])["task"], "any-to-any")
        self.assertEqual(openrouter("acme/one", outputs=["smell"])["task"], "other")

    @patch("registry.http_get")
    def test_ollama_names(self, http_get):
        http_get.return_value = (b'<a href="/library/one">a</a><a href="/library/one">b</a>'
                                 b'<a href="/library/one:7b">c</a><a href="/blog/x">d</a>')
        self.assertEqual(registry.fetch_ollama(),
                         [{"id": "ollama/one", "publisher": "ollama", "task": "text-generation"}])
        http_get.assert_called_once()

    @patch("registry.urlopen")
    def test_huggingface_pages_follow_the_link_header(self, urlopen):
        resp = urlopen.return_value.__enter__.return_value
        resp.read.return_value = b'[{"id": "acme/one", "downloads": 100}]'
        resp.headers = {"Link": '<https://huggingface.co/api/models?cursor=abc>; rel="next"'}
        with patch.object(registry, "HF_TAGS", {"text-generation": 2}):
            records = registry.fetch_huggingface()
        urls = [c.args[0].full_url for c in urlopen.call_args_list]
        self.assertEqual(len(urls), 3)
        self.assertIn("sort=downloads", urls[0])
        self.assertIn("expand=baseModels&expand=downloads", urls[0])
        self.assertEqual(urls[1], "https://huggingface.co/api/models?cursor=abc")
        self.assertIn("sort=trendingScore", urls[2])
        self.assertEqual({r["id"] for r in records}, {"acme/one"})


class TestIdentity(unittest.TestCase):
    def test_same_id_ignoring_case_is_merged(self):
        out = build(huggingface=[hf("Acme/One"), hf("Acme/One")], openrouter=[openrouter("acme/one")])
        self.assertEqual(list(out), ["Acme/One"])
        self.assertEqual(out["Acme/One"]["sources"], ["huggingface", "openrouter"])

    def test_openrouter_huggingface_id_is_merged(self):
        out = build(huggingface=[hf("Acme-AI/One")], openrouter=[openrouter("acme/one-chat", "acme-ai/one")])
        self.assertEqual(out["Acme-AI/One"]["sources"], ["huggingface", "openrouter"])
        self.assertEqual(len(out), 1)

    def test_similar_names_and_ollama_stay_separate(self):
        out = build(huggingface=[hf("acme/one"), hf("acme/one-chat"), hf("other/one")],
                    ollama=[{"id": "ollama/one", "publisher": "ollama", "task": "text-generation"}])
        self.assertEqual(list(out), ["acme/one", "acme/one-chat", "ollama/one", "other/one"])


class TestTier(unittest.TestCase):
    def test_tiers(self):
        base = {"baseModels": {"relation": "finetune", "models": [{"id": "x/y"}]}}
        recent = {"createdAt": "2026-10-03T00:00:00Z"}
        out = build(atlas(("acme/listed", [])), huggingface=[
            hf("acme/listed", **base),
            hf("acme/popular", 10_000),
            hf("acme/new", **recent),
            hf("acme/popular-tune", 1_000_000, **base, **recent),
            hf("acme/old", 9_999, createdAt="2026-10-02T00:00:00Z"),
        ])
        self.assertEqual({k: v["tier"] for k, v in out.items()}, {
            "acme/listed": "core", "acme/popular": "core", "acme/new": "emerging",
            "acme/popular-tune": "community", "acme/old": "other",
        })


class TestPages(unittest.TestCase):
    def test_page_matches_ids_and_aliases_ignoring_case(self):
        out = build(atlas(("acme/one", []), ("acme/two", ["Acme-AI/Two"])),
                    huggingface=[hf("Acme/One"), hf("acme-ai/two"), hf("acme/three")])
        self.assertEqual(out["Acme/One"]["page"], "acme/one")
        self.assertEqual(out["acme-ai/two"]["page"], "acme/two")
        self.assertNotIn("page", out["acme/three"])
        self.assertEqual(len(out), 3)

    def test_page_is_found_through_the_openrouter_id(self):
        out = build(atlas(("acme/one-chat", [])), huggingface=[hf("Acme-AI/One")],
                    openrouter=[openrouter("acme/one-chat", "Acme-AI/One")])
        self.assertEqual(list(out), ["Acme-AI/One"])
        self.assertEqual(out["Acme-AI/One"]["page"], "acme/one-chat")

    def test_every_atlas_model_is_listed(self):
        out = build(atlas(("acme/a", []), ("acme/b", []), ("solo", [])),
                    openrouter=[openrouter("acme/a", "acme/repo"), openrouter("acme/b", "acme/repo")])
        self.assertEqual({m["page"] for m in out.values()}, {"acme/a", "acme/b", "solo"})
        self.assertEqual(out["acme/b"]["sources"], ["openrouter"])
        self.assertEqual(out["solo"], {"id": "solo", "publisher": "acme", "task": "text-generation",
                                       "sources": [], "tier": "core", "page": "solo"})


class TestLinkRepos(unittest.TestCase):
    def test_links_a_repo_only_when_it_is_clear(self):
        def repo(repo_id, page):
            return {"id": repo_id, "page": page, "sources": ["huggingface"]}
        canonical = {"companies": {"acme": {"models": [
            {"id": "acme/one-chat"},
            {"id": "acme/v3", "architecture_specs": {"source_url": "https://huggingface.co/Acme-AI/V3"}},
            {"id": "acme/v9", "architecture_specs": {"source_url": "https://huggingface.co/Acme-AI"}},
            {"id": "acme/api"},
        ]}}}
        models = [repo("Acme-AI/One", "acme/one-chat"), repo("Acme-AI/V4-Pro", "acme/v3"), repo("Acme-AI/V4-Flash", "acme/v3")]
        self.assertTrue(registry.link_repos(canonical, models))
        self.assertEqual([m.get("hugging_face_repo") for m in canonical["companies"]["acme"]["models"]],
                         ["Acme-AI/One", "Acme-AI/V3", None, None])
        self.assertFalse(registry.link_repos(canonical, models))


class TestListedDates(unittest.TestCase):
    def test_uses_the_earliest_date_of_the_right_repo(self):
        canonical = {"companies": {"acme": {"models": [
            {"id": "acme/one", "hugging_face_repo": "Acme-AI/One"}, {"id": "acme/v3"}, {"id": "acme/api"}]}}}
        models = [
            {"id": "Acme-AI/One", "page": "acme/one", "sources": ["huggingface"], "created_at": "2026-02-02"},
            {"id": "acme/one", "page": "acme/one", "sources": ["openrouter"], "created_at": "2026-02-01"},
            {"id": "Acme-AI/V4", "page": "acme/v3", "sources": ["huggingface"], "created_at": "2026-03-01"},
        ]
        self.assertTrue(registry.set_listed_dates(canonical, models))
        self.assertEqual([m.get("listed_at") for m in canonical["companies"]["acme"]["models"]], ["2026-02-01", None, None])
        self.assertFalse(registry.set_listed_dates(canonical, models))


class TestMain(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.path = Path(tmp.name) / "registry.json"
        canonical = Path(tmp.name) / "data.json"
        canonical.write_text(json.dumps(atlas(("acme/one-chat", []))))
        self.sources = {
            "huggingface": Mock(return_value=[hf("Acme-AI/One", 500), hf("acme/two", 60)]),
            "openrouter": Mock(return_value=[openrouter("acme/one-chat", "Acme-AI/One"), openrouter("acme/api")]),
            "ollama": Mock(return_value=[{"id": "ollama/one", "publisher": "ollama", "task": "text-generation"}]),
        }
        for p in (patch.object(registry, "SOURCES", self.sources),
                  patch.object(registry, "CANONICAL_PATH", canonical),
                  patch.object(registry, "configure_logging")):
            p.start()
            self.addCleanup(p.stop)
        write_run = patch.object(registry, "write_run")
        self.write_run = write_run.start()
        self.addCleanup(write_run.stop)

    def models(self):
        return json.loads(self.path.read_text())["models"]

    def test_failed_source_keeps_its_entries(self):
        self.assertEqual(registry.main(self.path), 0)
        before = self.models()
        for name in self.sources:
            with self.subTest(name), patch.dict(self.sources, {name: Mock(side_effect=RuntimeError("down"))}):
                self.assertEqual(registry.main(self.path), 1)
                self.assertEqual(self.models(), before)
                self.assertEqual(self.write_run.call_args.args[0].errors, [f"{name}: RuntimeError: down"])

    def test_source_that_lost_most_models_counts_as_failed(self):
        self.sources["huggingface"].return_value = [hf(f"acme/m{i}", 50) for i in range(5)]
        registry.main(self.path)
        before = self.models()
        self.sources["huggingface"].return_value = [hf("acme/m0", 50), hf("acme/m1", 50)]
        self.assertEqual(registry.main(self.path), 1)
        self.assertEqual(self.models(), before)

    def test_empty_source_counts_as_failed(self):
        registry.main(self.path)
        before = self.models()
        self.sources["ollama"].return_value = []
        self.assertEqual(registry.main(self.path), 1)
        self.assertEqual(self.models(), before)

    def test_working_sources_still_update_when_one_fails(self):
        registry.main(self.path)
        self.sources["openrouter"].side_effect = RuntimeError("down")
        self.sources["huggingface"].return_value = [hf("Acme-AI/One", 900)]
        registry.main(self.path)
        out = {m["id"]: m for m in self.models()}
        self.assertEqual(out["Acme-AI/One"]["downloads"], 900)
        self.assertEqual(out["Acme-AI/One"]["page"], "acme/one-chat")
        self.assertIn("acme/api", out)
        self.assertNotIn("acme/two", out)

    def test_unchanged_registry_is_not_rewritten(self):
        with patch.object(registry, "now", return_value="first"):
            registry.main(self.path)
        before = self.path.read_bytes()
        with patch.object(registry, "now", return_value="second"):
            registry.main(self.path)
            self.assertEqual(self.path.read_bytes(), before)
            self.sources["huggingface"].return_value = [hf("Acme-AI/One", 501)]
            registry.main(self.path)
        self.assertEqual(json.loads(self.path.read_text())["generated_at"], "second")

    def test_file_has_one_sorted_model_per_line(self):
        registry.main(self.path)
        rows = [json.loads(line.rstrip(",")) for line in self.path.read_text().splitlines()[1:-1]]
        self.assertEqual(rows, self.models())
        self.assertEqual([r["id"] for r in rows], sorted(r["id"] for r in rows))


if __name__ == "__main__":
    unittest.main()
