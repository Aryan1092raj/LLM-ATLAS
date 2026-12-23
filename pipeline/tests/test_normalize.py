import unittest
from pipeline.resolve.normalize import normalize_name, exact_match


class TestNormalize(unittest.TestCase):
    def test_normalize_name(self):
        self.assertEqual(normalize_name("Meta-Llama-3-8B-Instruct"), "meta-llama-3-8b-instruct")
        self.assertEqual(normalize_name("GPT-4o mini"), "gpt-4o-mini")

    def test_exact_match(self):
        aliases = {"gpt-4o": "openai/gpt-4o", "claude-3.5-sonnet": "anthropic/claude-3.5-sonnet"}
        self.assertEqual(exact_match("gpt-4o", aliases), "openai/gpt-4o")
        self.assertIsNone(exact_match("nonexistent-model", aliases))


if __name__ == "__main__":
    unittest.main()
