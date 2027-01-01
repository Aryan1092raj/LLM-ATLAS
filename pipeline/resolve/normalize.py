"""
Entity resolution per TRD §5.2.

Two stages:
  1. Name normalization — lowercase, strip provider prefix, full release dates
     and parenthetical tags. Version numbers are kept: gpt-5 is not gpt-5.1.
  2. Matching — exact match against known aliases.

Public surface:
    normalize_name(s) -> str
    exact_match(candidate, aliases) -> Optional[str]
"""
from __future__ import annotations

import re
from typing import Optional


PUBLISHER_ALIASES = {"zai-org": "z-ai"}


def canonical_id(model_id: str) -> str:
    """Return the explicit publisher and case canonical form for a model id."""
    value = (model_id or "").strip().lower()
    if "/" not in value:
        return value
    publisher, name = value.split("/", 1)
    return f"{PUBLISHER_ALIASES.get(publisher, publisher)}/{name}"


# ---------------------------------------------------------------------------
# Name normalization
# ---------------------------------------------------------------------------

# Common provider / org prefixes seen in Hugging Face + OpenRouter ids.
# Each alternative requires a trailing "/" so we never strip a bare name
# that just happens to start with a vendor string (e.g., "Qwen2.5-...").
PROVIDER_PREFIX = re.compile(
    r"^(?:"
    r"openai/|"
    r"meta-llama/|"
    r"anthropic/|"
    r"google/|"
    r"deepseek/|"
    r"deepseek-ai/|"
    r"mistralai/|"
    r"mistral/|"
    r"qwen/|"
    r"tiiuae/|"
    r"nanbeige/|"
    r"xai/|"
    r"cohere/|"
    r"stabilityai/|"
    r"bytedance/|"
    r"01-ai/|"
    r"nousresearch/|"
    r"allenai/"
    r")",
    re.IGNORECASE,
)

# Full release dates only: "-2024-04-09", "-20240409".
SUFFIX_PATTERN = re.compile(r"[-_]20\d{2}(?:-\d{2}-\d{2}|\d{4})$")

# Parenthetical tags at end of name: "(base)", "(Instruct)", etc.
PARENTHETICAL = re.compile(r"\s*\([^)]*\)\s*$")

# Whitespace + common separators to collapse into a single hyphen.
# Includes ":" because OpenRouter names sometimes use "Vendor: Model" form.
WS = re.compile(r"[\s_\-:]+")


def normalize_name(s: str) -> str:
    """Normalize a model name for matching. Idempotent."""
    if not s:
        return ""
    s = s.strip()
    # Strip provider prefix (and the trailing slash, if any).
    s = PROVIDER_PREFIX.sub("", s)
    if s.startswith("/"):
        s = s[1:]
    # Strip parenthetical tags.
    s = PARENTHETICAL.sub("", s)
    # Strip trailing release date.
    s = SUFFIX_PATTERN.sub("", s)
    # Collapse whitespace + common separators to a single hyphen.
    s = WS.sub("-", s.lower()).strip("-")
    return s


# ---------------------------------------------------------------------------
# Matching
# ---------------------------------------------------------------------------

def exact_match(candidate_norm: str, aliases: dict[str, str]) -> Optional[str]:
    """Return canonical name if candidate matches any normalized alias."""
    return aliases.get(candidate_norm)
