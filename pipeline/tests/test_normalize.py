import unittest
from pipeline.resolve.normalize import normalize_name, exact_match
from pipeline.resolve.normalize import canonical_id
from pipeline.normalize import CanonicalIndex, process_source
from pipeline.lib import RunStats


class TestNormalize(unittest.TestCase):
    def test_normalize_name(self):
        self.assertEqual(normalize_name("Meta-Llama-3-8B-Instruct"), "meta-llama-3-8b-instruct")
        self.assertEqual(normalize_name("GPT-4o mini"), "gpt-4o-mini")

    def test_exact_match(self):
        aliases = {"gpt-4o": "openai/gpt-4o", "claude-3.5-sonnet": "anthropic/claude-3.5-sonnet"}
        self.assertEqual(exact_match("gpt-4o", aliases), "openai/gpt-4o")
        self.assertIsNone(exact_match("nonexistent-model", aliases))

    def test_explicit_publisher_and_case_identity(self):
        self.assertEqual(canonical_id("moonshotai/Kimi-K3"), "moonshotai/kimi-k3")
        self.assertEqual(canonical_id("zai-org/GLM-4.5"), "z-ai/glm-4.5")
        self.assertNotEqual(canonical_id("unsloth/Kimi-K3"), canonical_id("moonshotai/Kimi-K3"))

    def test_process_source_suppresses_case_and_publisher_aliases(self):
        idx = CanonicalIndex(ids={"moonshotai/kimi-k3", "z-ai/glm-4.5"})
        out = process_source("openrouter", [
            {"id": "moonshotai/Kimi-K3", "name": "Kimi K3"},
            {"id": "z-ai/glm-4.5", "name": "GLM 4.5"},
        ], idx, RunStats(source="test"))
        self.assertEqual(out["new"], [])
        self.assertEqual(len(out["matched"]), 2)


if __name__ == "__main__":
    unittest.main()
