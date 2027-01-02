"""
Pipeline orchestrator.

Runs each fetcher, then normalize, enrich and registry, in sequence. Designed to be
the single entry point for the GitHub Actions cron job.

Run:
    python -m pipeline.run
"""
from __future__ import annotations

import sys
import traceback
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from lib import configure_logging, log  # type: ignore  # log imported via module

from fetchers import arena, huggingface, leaderboard, openrouter  # noqa: F401
import normalize
import enrich.enrich as enrich_mod
import measurements
import registry


FETCHERS = [
    ("openrouter", openrouter.main),
    ("huggingface", huggingface.main),
    ("leaderboard", leaderboard.main),
    ("arena", arena.main),
]


def main() -> int:
    configure_logging()
    rc = 0

    for name, fn in FETCHERS:
        log.info("=" * 60)
        log.info("fetcher: %s", name)
        log.info("=" * 60)
        try:
            fetcher_rc = fn()
            if fetcher_rc:
                log.warning("fetcher %s returned non-zero (%s)", name, fetcher_rc)
                rc = rc or int(fetcher_rc)
        except SystemExit as e:
            if e.code:
                log.warning("fetcher %s exited non-zero (%s)", name, e.code)
                rc = rc or int(e.code)
        except Exception:
            log.error("fetcher %s crashed:\n%s", name, traceback.format_exc())
            rc = 1

    log.info("=" * 60)
    log.info("normalize")
    log.info("=" * 60)
    try:
        step_rc = normalize.main()
        rc = rc or step_rc
    except SystemExit as e:
        rc = rc or int(e.code or 0)
    except Exception:
        log.error("normalize crashed:\n%s", traceback.format_exc())
        rc = 1

    log.info("=" * 60)
    log.info("enrich")
    log.info("=" * 60)
    try:
        step_rc = enrich_mod.main()
        rc = rc or step_rc
    except SystemExit as e:
        rc = rc or int(e.code or 0)
    except Exception:
        log.error("enrich crashed:\n%s", traceback.format_exc())
        rc = 1

    return rc


def run_step(name: str, fn) -> int:
    """Kept out of main() because the tests call main() and must not use the network."""
    log.info("=" * 60)
    log.info(name)
    log.info("=" * 60)
    try:
        return fn()
    except Exception:
        log.error("%s crashed:\n%s", name, traceback.format_exc())
        return 1


if __name__ == "__main__":
    rc = main()
    rc = run_step("registry", registry.main) or rc
    rc = run_step("measurements", measurements.main) or rc
    log.info("pipeline complete (rc=%d)", rc)
    raise SystemExit(rc)