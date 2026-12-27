#!/usr/bin/env python3
"""Unified entry point for workout data sync, shared by all build scripts.

Default source is ``opengym``. Use ``--source interval`` or set the
``SYNC_SOURCE=interval`` environment variable to explicitly sync from
Intervals.icu instead.

Usage:
    python run_page/sync_workout_data.py                    # default: opengym
    python run_page/sync_workout_data.py --source interval  # explicit interval
    SYNC_SOURCE=interval python run_page/sync_workout_data.py
"""

import argparse
import os
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))

DEFAULT_SOURCE = "opengym"

SOURCES = {
    "opengym": "open_gym_sync.py",
    "interval": "interval_icu_sync.py",
}

ALIASES = {
    "opengym": "opengym",
    "open_gym": "opengym",
    "open-gym": "opengym",
    "gym": "opengym",
    "interval": "interval",
    "intervals": "interval",
    "interval_icu": "interval",
    "interval-icu": "interval",
    "intervals_icu": "interval",
    "icu": "interval",
}


def normalize_source(value):
    """Map a user-supplied source name/alias to a canonical source key."""
    return ALIASES.get((value or "").strip().lower())


def resolve_source(cli_source=None, env=None):
    """Resolve sync source: CLI flag > SYNC_SOURCE env var > default (opengym)."""
    env = os.environ if env is None else env
    raw = cli_source or env.get("SYNC_SOURCE") or DEFAULT_SOURCE
    source = normalize_source(raw)
    if not source:
        supported = ", ".join(sorted(SOURCES))
        raise ValueError(
            f"Unsupported sync source '{raw}'. Expected one of: {supported}"
        )
    return source


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--source",
        help="Data sync source: opengym (default) or interval",
    )
    parser.add_argument(
        "extra",
        nargs=argparse.REMAINDER,
        help="Arguments forwarded to the selected source script",
    )
    args = parser.parse_args(argv)

    try:
        source = resolve_source(args.source)
    except ValueError as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 2

    extra = list(args.extra)
    if extra and extra[0] == "--":
        extra = extra[1:]

    script = os.path.join(HERE, SOURCES[source])
    print(f"Syncing workout data with source: {source} ({SOURCES[source]})")
    return subprocess.call([sys.executable, script, *extra])


if __name__ == "__main__":
    raise SystemExit(main())
