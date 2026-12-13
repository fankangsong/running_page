#!/usr/bin/env python3
"""Fetch strength-training records & details from the openGym HTTP API and
persist them into dedicated SQLite tables.

The existing workout heatmap data (``activities`` table -> ``workout.json``)
is NEVER touched by this script. Everything written here lives in the new
``gym_workouts`` / ``gym_workout_entries`` / ``gym_workout_sets`` tables, plus
a compact ``src/static/workout-detail.json`` export consumed by the homepage
workout hover popup.

API:  http://192.168.100.3:8080/gym/api
Auth: OPEN_GYM_API_KEY from .env (a scoped ``ogt_`` token with workouts:view).

Usage:
    python run_page/open_gym_sync.py                 # sync all workouts
    python run_page/open_gym_sync.py --date 2026-12-13  # sync one day
    python run_page/open_gym_sync.py --today          # sync today only
"""

import argparse
import json
import os
import sys
import urllib.error
import urllib.request
from datetime import datetime

# Make local imports work when invoked as `python run_page/open_gym_sync.py`.
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

# Compute paths locally so this script has no dependency on config.py's
# optional third-party imports (e.g. PyYAML).
PROJECT_ROOT = os.path.dirname(HERE)
ENV_FILE = os.path.join(PROJECT_ROOT, ".env")
SQL_FILE = os.path.join(HERE, "data.db")
WORKOUT_DETAIL_JSON_FILE = os.path.join(
    PROJECT_ROOT, "src", "static", "workout-detail.json"
)

from gym_db import (  # noqa: E402
    connect as db_connect,
    load_all_details,
    replace_workout,
)

DEFAULT_BASE_URL = "http://192.168.100.3:8080/gym/api"
EXERCISES_MAP_FILE = os.path.join(HERE, "open_gym_exercises.json")


def read_env(path=ENV_FILE):
    """Minimal .env parser: KEY=VALUE lines, ignores comments/blanks."""
    env = {}
    if not os.path.exists(path):
        return env
    with open(path, encoding="utf-8") as f:
        for raw in f:
            line = raw.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, value = line.split("=", 1)
            env[key.strip()] = value.strip().strip('"').strip("'")
    return env


def api_get(url, token):
    req = urllib.request.Request(
        url,
        headers={
            "Authorization": f"Bearer {token}",
            "Accept": "application/json",
        },
    )
    with urllib.request.urlopen(req, timeout=20) as resp:
        return json.loads(resp.read().decode("utf-8"))


def load_exercise_meta(state):
    """id -> {name, bodyPart, equipment} from the bundled map + customEx."""
    meta = {}
    if os.path.exists(EXERCISES_MAP_FILE):
        with open(EXERCISES_MAP_FILE, encoding="utf-8") as f:
            raw = json.load(f)
        for eid, info in raw.items():
            meta[str(eid)] = {
                "name": info.get("n") or eid,
                "bodyPart": info.get("bp"),
                "equipment": info.get("eq"),
            }
    for custom in state.get("customEx") or []:
        eid = str(custom.get("id", ""))
        if not eid:
            continue
        meta[eid] = {
            "name": custom.get("n") or custom.get("name") or eid,
            "bodyPart": custom.get("bp") or custom.get("bodyPart"),
            "equipment": custom.get("eq") or custom.get("equipment"),
        }
    return meta


def normalize_workout(workout, meta):
    """Turn one API workout into our own detail shape (stable field names)."""
    entries = []
    for idx, entry in enumerate(workout.get("entries") or []):
        eid = str(entry.get("id", ""))
        info = meta.get(eid, {})
        sets = []
        for set_idx, s in enumerate(entry.get("sets") or []):
            sets.append(
                {
                    "index": set_idx + 1,
                    "w": s.get("w"),
                    "r": s.get("r"),
                    "sec": s.get("sec"),
                    "done": bool(s.get("done", True)),
                    "rir": s.get("rir"),
                    "rpe": s.get("rpe"),
                }
            )
        entries.append(
            {
                "id": eid,
                "name": info.get("name") or eid,
                "bodyPart": info.get("bodyPart"),
                "equipment": info.get("equipment"),
                "topWeight": entry.get("topW"),
                "sets": sets,
            }
        )
    return {
        "id": workout.get("id"),
        "day": workout.get("d"),
        "name": workout.get("name") or "Training",
        "start": workout.get("start"),
        "end": workout.get("end"),
        "volume": workout.get("vol") or 0,
        "unit": "kg",
        "prs": workout.get("prs") or [],
        "entries": entries,
    }


def save_to_db(conn, details):
    """Upsert normalized workouts. Re-running is idempotent per workout id."""
    synced_at = datetime.now().isoformat(timespec="seconds")
    count = 0
    for item in details:
        if not item["id"] or not item["day"]:
            continue
        replace_workout(conn, item, synced_at)
        count += 1
    conn.commit()
    return count


def export_detail_json(details):
    """Write a date-keyed JSON file for the frontend popup."""
    by_date = {}
    for item in details:
        day = item["day"]
        if not day:
            continue
        # Drop per-set rir/rpe in the web export to keep the payload small.
        lean = dict(item)
        lean["entries"] = [
            dict(
                entry,
                sets=[
                    {k: s[k] for k in ("index", "w", "r", "sec", "done") if s[k] is not None}
                    for s in entry["sets"]
                ],
            )
            for entry in item["entries"]
        ]
        by_date.setdefault(day, []).append(lean)

    payload = {
        "generatedAt": datetime.now().isoformat(timespec="seconds"),
        "source": "openGym",
        "byDate": by_date,
    }
    with open(WORKOUT_DETAIL_JSON_FILE, "w", encoding="utf-8") as f:
        json.dump(payload, f, ensure_ascii=False, indent=2)
    return len(by_date)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--date", help="Only sync workouts on this YYYY-MM-DD.")
    parser.add_argument("--today", action="store_true", help="Only sync today.")
    parser.add_argument("--no-export", action="store_true", help="Skip JSON export.")
    parser.add_argument("--base-url", help="Override API base URL.")
    args = parser.parse_args()

    env = read_env()
    token = env.get("OPEN_GYM_API_KEY")
    if not token:
        print("ERROR: OPEN_GYM_API_KEY not found in .env", file=sys.stderr)
        return 1

    base_url = (args.base_url or env.get("OPEN_GYM_BASE_URL") or DEFAULT_BASE_URL).rstrip("/")
    meta = None
    try:
        payload = api_get(f"{base_url}/token/data", token)
    except urllib.error.HTTPError as exc:
        print(f"ERROR: API returned HTTP {exc.code}: {exc.reason}", file=sys.stderr)
        return 1
    except Exception as exc:  # network errors
        print(f"ERROR: could not reach {base_url}: {exc}", file=sys.stderr)
        return 1

    state = payload.get("state")
    if not state:
        print("No state returned by API (nothing synced yet).")
        return 0

    meta = load_exercise_meta(state)
    workouts = state.get("workouts") or []

    target_date = args.date
    if args.today:
        target_date = datetime.now().strftime("%Y-%m-%d")
    if target_date:
        workouts = [w for w in workouts if w.get("d") == target_date]

    details = [normalize_workout(w, meta) for w in workouts]
    details = [d for d in details if d["id"] and d["day"]]

    conn = db_connect(SQL_FILE)
    try:
        saved = save_to_db(conn, details)
        # Export from the FULL table, never just the date-filtered subset.
        full_details = load_all_details(conn) if not args.no_export else []
    finally:
        conn.close()

    day_count = 0
    if not args.no_export:
        day_count = export_detail_json(full_details)

    print(f"Fetched {len(details)} workouts from {base_url}")
    print(f"Saved {saved} workouts into DB ({SQL_FILE})")
    if not args.no_export:
        print(
            f"Exported {day_count} days to {WORKOUT_DETAIL_JSON_FILE}"
        )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
