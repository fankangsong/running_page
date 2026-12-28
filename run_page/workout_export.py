#!/usr/bin/env python3
"""
Export strength-training workouts to src/static/workout.json for the
homepage WORKOUT HEATMAP module, merging BOTH sources:

1. activities table  — historical WeightTraining/Workout stock data (interval.icu)
2. gym_workouts table — openGym strength-training records

Merge rule: dates that openGym covers win (they carry set-by-set detail and
are clickable in the heatmap); on those dates interval stock rows are dropped
to avoid double counting the same session. All other historical rows stay.

Only uses the standard library (sqlite3) — no sqlalchemy/geopy/config deps.

Usage:
    python run_page/workout_export.py
"""

import json
import os
import sys
from datetime import datetime, timezone, timedelta

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

PROJECT_ROOT = os.path.dirname(HERE)
SQL_FILE = os.path.join(HERE, "data.db")
WORKOUT_JSON_FILE = os.path.join(PROJECT_ROOT, "src", "static", "workout.json")

from gym_db import connect as db_connect, load_all_details  # noqa: E402

# openGym 记录均为力量训练，统一映射为 WeightTraining（热力图按 type 区分图例）
WORKOUT_TYPE = "WeightTraining"

# activities 表中的历史 workout 存量类型
STOCK_WORKOUT_TYPES = ("WeightTraining", "Workout")

# Asia/Shanghai，与项目 BASE_TIMEZONE 保持一致
CST = timezone(timedelta(hours=8))

# activities 表列与前端 ACTIVITY_KEYS 对应
STOCK_COLUMNS = [
    "run_id", "name", "distance", "moving_time", "elapsed_time", "type",
    "subtype", "start_date", "start_date_local", "location_country",
    "summary_polyline", "average_heartrate", "max_heartrate", "average_speed",
    "max_speed", "average_cadence", "calories", "device_name",
    "elevation_gain", "elev_high", "elev_low",
]


def _format_hms(total_seconds: int) -> str:
    """Format seconds as 'H:MM:SS' (convertMovingTime2Sec-compatible)."""
    hours, rem = divmod(max(total_seconds, 0), 3600)
    minutes, seconds = divmod(rem, 60)
    return f"{hours}:{minutes:02d}:{seconds:02d}"


def _interval_time_to_hms(value: str) -> str:
    """Convert SQLAlchemy Interval text ('1970-01-01 00:16:32.000000')
    to 'H:MM:SS' for the frontend."""
    if not value:
        return "0:00:00"
    # 取时间部分并去掉小数秒
    time_part = value.split(" ")[-1].split(".")[0]  # '00:16:32'
    parts = time_part.split(":")
    if len(parts) == 3:
        h, m, s = (int(p) for p in parts)
        return _format_hms(h * 3600 + m * 60 + s)
    return time_part


def _to_activity_shape(item: dict) -> dict:
    """Map one openGym workout to the Activity dict shape the frontend expects."""
    start_ms = item.get("start")
    end_ms = item.get("end")

    if start_ms:
        start_dt_utc = datetime.fromtimestamp(start_ms / 1000, tz=timezone.utc)
        start_dt_local = datetime.fromtimestamp(start_ms / 1000, tz=CST)
        start_date = start_dt_utc.strftime("%Y-%m-%d %H:%M:%S+00:00")
        start_date_local = start_dt_local.strftime("%Y-%m-%d %H:%M:%S")
    else:
        # 兜底：无时间戳时用 day 日期
        start_date = f"{item.get('day', '')} 00:00:00+00:00"
        start_date_local = f"{item.get('day', '')} 00:00:00"

    duration_seconds = 0
    if start_ms and end_ms and end_ms > start_ms:
        duration_seconds = int((end_ms - start_ms) / 1000)
    moving_time = _format_hms(duration_seconds)

    return {
        "run_id": item.get("id"),
        "name": item.get("name") or "Training",
        "distance": 0.0,
        "moving_time": moving_time,
        "elapsed_time": moving_time,
        "type": WORKOUT_TYPE,
        "subtype": WORKOUT_TYPE,
        "start_date": start_date,
        "start_date_local": start_date_local,
        "location_country": None,
        "summary_polyline": "",
        "average_heartrate": None,
        "max_heartrate": None,
        "average_speed": 0.0,
        "max_speed": None,
        "average_cadence": None,
        "calories": None,
        "device_name": None,
        "elevation_gain": 0.0,
        "elev_high": None,
        "elev_low": None,
    }


def _stock_row_to_shape(row: tuple) -> dict:
    """Map one activities-table stock row to the Activity dict shape."""
    raw = dict(zip(STOCK_COLUMNS, row))
    raw["moving_time"] = _interval_time_to_hms(raw["moving_time"])
    raw["elapsed_time"] = _interval_time_to_hms(raw["elapsed_time"])
    # DB 中存在 '2026-12-12 09:35:33Z' 与 '+00:00' 两种结尾，统一为 '+00:00'
    if raw["start_date"] and raw["start_date"].endswith("Z"):
        raw["start_date"] = raw["start_date"][:-1] + "+00:00"
    return raw


def export_workouts() -> int:
    """Export merged (interval stock + openGym) workouts to workout.json.

    Returns:
        Number of exported workouts.
    """
    import sqlite3

    conn = sqlite3.connect(SQL_FILE)
    try:
        # 来源 1：activities 表历史存量（interval 来源）
        placeholders = ", ".join("?" for _ in STOCK_WORKOUT_TYPES)
        rows = conn.execute(
            f"SELECT {', '.join(STOCK_COLUMNS)} FROM activities "
            f"WHERE type IN ({placeholders}) "
            f"ORDER BY start_date_local",
            STOCK_WORKOUT_TYPES,
        ).fetchall()
        stock = [_stock_row_to_shape(r) for r in rows]

        # 来源 2：openGym（gym_workouts 表，同一个 data.db）
        gym_conn = db_connect(SQL_FILE)
        try:
            gym_details = load_all_details(gym_conn)
        finally:
            gym_conn.close()
        opengym = [_to_activity_shape(d) for d in gym_details]
    finally:
        conn.close()

    # 合并：openGym 覆盖的日期优先，避免同一天重复计数
    opengym_days = {a["start_date_local"][:10] for a in opengym}
    stock_kept = [a for a in stock if a["start_date_local"][:10] not in opengym_days]

    data = stock_kept + opengym
    data.sort(key=lambda a: a["start_date_local"])

    with open(WORKOUT_JSON_FILE, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)

    print(f"Exported {len(data)} workouts to {WORKOUT_JSON_FILE}")
    print(f"  interval stock: {len(stock)} (kept {len(stock_kept)}, "
          f"deduped {len(stock) - len(stock_kept)} on openGym dates)")
    print(f"  openGym: {len(opengym)}")
    if data:
        dates = sorted({a["start_date_local"][:10] for a in data})
        print(f"  Date range: {dates[0]} ~ {dates[-1]}")

    return len(data)


if __name__ == "__main__":
    export_workouts()
