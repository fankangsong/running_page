"""SQLite storage for openGym strength-training details.

Uses only the Python standard library (``sqlite3``) so the sync script runs
without the project's heavier third-party requirements.

These tables are intentionally separate from ``activities`` / ``activity_laps``
/ ``activity_streams``. The existing workout heatmap is built from
``activities`` -> ``src/static/workout.json`` and must stay untouched; these
tables only hold the set-by-set detail fetched from the openGym API.
"""

import json
import sqlite3


SCHEMA = """
CREATE TABLE IF NOT EXISTS gym_workouts (
    id          TEXT PRIMARY KEY,
    day         TEXT NOT NULL,
    name        TEXT,
    start       REAL,
    end         REAL,
    volume      REAL,
    unit        TEXT DEFAULT 'kg',
    prs         TEXT DEFAULT '[]',
    synced_at   TEXT
);
CREATE INDEX IF NOT EXISTS idx_gym_workouts_day ON gym_workouts(day);

CREATE TABLE IF NOT EXISTS gym_workout_entries (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    workout_id      TEXT NOT NULL,
    exercise_id     TEXT,
    exercise_name   TEXT,
    body_part       TEXT,
    equipment       TEXT,
    top_weight      REAL,
    position        INTEGER
);
CREATE INDEX IF NOT EXISTS idx_gym_entries_workout ON gym_workout_entries(workout_id);

CREATE TABLE IF NOT EXISTS gym_workout_sets (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    entry_id    INTEGER NOT NULL,
    set_index   INTEGER,
    weight      REAL,
    reps        REAL,
    seconds     REAL,
    done        INTEGER DEFAULT 1,
    rir         REAL,
    rpe         REAL
);
CREATE INDEX IF NOT EXISTS idx_gym_sets_entry ON gym_workout_sets(entry_id);
"""


def connect(db_path):
    """Open the DB, ensure the gym detail tables exist, return a connection."""
    conn = sqlite3.connect(db_path)
    conn.executescript(SCHEMA)
    # Lightweight migration: add prs to older gym_workouts tables.
    cols = {row[1] for row in conn.execute("PRAGMA table_info(gym_workouts)")}
    if "prs" not in cols:
        conn.execute("ALTER TABLE gym_workouts ADD COLUMN prs TEXT DEFAULT '[]'")
        conn.commit()
    return conn


def load_all_details(conn):
    """Rebuild normalized detail records from the full DB (for export).

    Export always uses the whole table so a `--date`/`--today` sync can never
    truncate the historical detail JSON.
    """
    workouts = []
    for row in conn.execute(
        "SELECT id, day, name, start, end, volume, unit, prs "
        "FROM gym_workouts ORDER BY day, id"
    ).fetchall():
        wid, day, name, start, end, volume, unit, prs = row
        entries = []
        entry_rows = conn.execute(
            "SELECT id, exercise_id, exercise_name, body_part, equipment, top_weight "
            "FROM gym_workout_entries WHERE workout_id = ? ORDER BY position, id",
            (wid,),
        ).fetchall()
        for e in entry_rows:
            eid, ex_id, ex_name, body_part, equipment, top_weight = e
            sets = []
            for s in conn.execute(
                "SELECT set_index, weight, reps, seconds, done "
                "FROM gym_workout_sets WHERE entry_id = ? ORDER BY set_index, id",
                (eid,),
            ).fetchall():
                sets.append(
                    {
                        "index": s[0],
                        "w": s[1],
                        "r": s[2],
                        "sec": s[3],
                        "done": bool(s[4]),
                    }
                )
            entries.append(
                {
                    "id": ex_id,
                    "name": ex_name,
                    "bodyPart": body_part,
                    "equipment": equipment,
                    "topWeight": top_weight,
                    "sets": sets,
                }
            )
        try:
            prs_list = json.loads(prs) if prs else []
        except (ValueError, TypeError):
            prs_list = []
        workouts.append(
            {
                "id": wid,
                "day": day,
                "name": name,
                "start": start,
                "end": end,
                "volume": volume or 0,
                "unit": unit or "kg",
                "prs": prs_list,
                "entries": entries,
            }
        )
    return workouts


def replace_workout(conn, item, synced_at):
    """Upsert one normalized workout, replacing its old entries/sets."""
    wid = item["id"]
    cur = conn.cursor()

    entry_ids = [
        r[0]
        for r in cur.execute(
            "SELECT id FROM gym_workout_entries WHERE workout_id = ?", (wid,)
        ).fetchall()
    ]
    for eid in entry_ids:
        cur.execute("DELETE FROM gym_workout_sets WHERE entry_id = ?", (eid,))
    cur.execute("DELETE FROM gym_workout_entries WHERE workout_id = ?", (wid,))
    cur.execute("DELETE FROM gym_workouts WHERE id = ?", (wid,))

    cur.execute(
        "INSERT INTO gym_workouts (id, day, name, start, end, volume, unit, prs, synced_at) "
        "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
        (
            wid,
            item["day"],
            item["name"],
            item["start"],
            item["end"],
            item["volume"],
            item["unit"],
            json.dumps(item.get("prs") or [], ensure_ascii=False),
            synced_at,
        ),
    )
    for pos, entry in enumerate(item["entries"]):
        cur.execute(
            "INSERT INTO gym_workout_entries "
            "(workout_id, exercise_id, exercise_name, body_part, equipment, top_weight, position) "
            "VALUES (?, ?, ?, ?, ?, ?, ?)",
            (
                wid,
                entry["id"],
                entry["name"],
                entry["bodyPart"],
                entry["equipment"],
                entry["topWeight"],
                pos,
            ),
        )
        entry_row_id = cur.lastrowid
        for s in entry["sets"]:
            cur.execute(
                "INSERT INTO gym_workout_sets "
                "(entry_id, set_index, weight, reps, seconds, done, rir, rpe) "
                "VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
                (
                    entry_row_id,
                    s["index"],
                    s["w"],
                    s["r"],
                    s["sec"],
                    1 if s["done"] else 0,
                    s["rir"],
                    s["rpe"],
                ),
            )
