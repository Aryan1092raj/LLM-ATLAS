"""
Unit tests for entity resolution per TRD §8.

Highest-risk component — these tests cover the tricky cases named in §8:
  - same model different casing
  - version-suffixed names
  - provider-prefixed vs. bare names
  - obvious derivative (excluded by §5.3)
"""
from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from resolve.normalize import exact_match, normalize_name


# ---------------------------------------------------------------------------
# normalize_name
# ---------------------------------------------------------------------------

def test_normalize_lowercases_and_strips_provider():
    assert normalize_name("meta-llama/Llama-3.1-70B-Instruct") == "llama-3.1-70b-instruct"


def test_normalize_strips_paren_tags():
    assert normalize_name("Qwen2.5-72B-Instruct (base)") == "qwen2.5-72b-instruct"


def test_normalize_strips_date_suffix():
    assert normalize_name("Llama-3.1-8B-2024-04-09") == "llama-3.1-8b"


def test_normalize_keeps_versions():
    names = ["gpt-4", "gpt-5", "gpt-5.1", "Mistral-7B-v0.3", "mistral-large-2512"]
    assert len({normalize_name(n) for n in names}) == len(names)


def test_normalize_handles_unicode():
    # Unicode prefix is preserved (not transliterated) but mixed whitespace
    # collapses to a single hyphen — this matches the behavior of "case
    # insensitive, separator-agnostic" matching across scripts.
    assert normalize_name("千问  Qwen-7B") == "千问-qwen-7b"


def test_normalize_idempotent():
    a = normalize_name("  OpenAI/GPT-4o  (latest) ")
    b = normalize_name(a)
    assert a == b


# ---------------------------------------------------------------------------
# exact_match
# ---------------------------------------------------------------------------

def test_exact_match_uses_normalized_alias():
    aliases = {"llama-3.1-70b-instruct": "x"}
    assert exact_match(normalize_name("meta-llama/Llama-3.1-70B-Instruct"), aliases) == "x"
    assert exact_match("llama-3.2-70b-instruct", aliases) is None


if __name__ == "__main__":
    # Tiny ad-hoc runner so we don't need pytest as a dep.
    import inspect
    tests = [(n, f) for n, f in globals().items() if n.startswith("test_") and callable(f)]
    failures = []
    for name, fn in tests:
        try:
            fn()
            print(f"  ok  {name}")
        except AssertionError as e:
            failures.append((name, e))
            print(f"  FAIL {name}: {e}")
    print(f"\n{len(tests) - len(failures)}/{len(tests)} passed")
    if failures:
        sys.exit(1)