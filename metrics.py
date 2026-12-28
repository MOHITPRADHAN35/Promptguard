import json
import math
import os
import sqlite3
import time
from contextlib import closing
from datetime import datetime, timezone
from statistics import mean
from uuid import uuid4

DB = os.getenv("DB_PATH", "requests.db")


def iso(t):
    return datetime.fromtimestamp(t, timezone.utc).isoformat()


def init():
    with closing(sqlite3.connect(DB)) as db:
        db.executescript("""
            PRAGMA journal_mode=WAL;
            CREATE TABLE IF NOT EXISTS logs (
                id TEXT PRIMARY KEY, ts REAL, mode TEXT, model TEXT, cacheStatus TEXT,
                statusCode INTEGER, latencyMs INTEGER, promptTokens INTEGER,
                completionTokens INTEGER, costUsd REAL, savedUsd REAL,
                redactions TEXT, promptPreview TEXT
            );
            CREATE INDEX IF NOT EXISTS recent ON logs(mode,ts DESC);
        """)


def record(mode, model, status, code, start, tokens, price, tags, preview):
    with closing(sqlite3.connect(DB)) as db, db:
        db.execute(
            "INSERT INTO logs VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)",
            (
                uuid4().hex,
                time.time(),
                mode,
                model,
                status,
                code,
                round((time.monotonic() - start) * 1000),
                *tokens,
                price if status == "MISS" else 0,
                price if status == "HIT" else 0,
                json.dumps(tags),
                preview[:180],
            ),
        )


def recent(mode, limit, events=False):
    condition = "AND (cacheStatus='BLOCKED' OR redactions!='[]')" if events else ""
    with closing(sqlite3.connect(DB)) as db:
        db.row_factory = sqlite3.Row
        rows = db.execute(
            f"""SELECT * FROM logs WHERE mode=? {condition}
                            ORDER BY ts DESC LIMIT ?""",
            (mode, limit),
        )
        result = []
        for row in rows:
            r = dict(row)
            r.pop("mode")
            r["timestamp"] = iso(r.pop("ts"))
            r["redactions"] = json.loads(r["redactions"])
            if not events:
                result.append(r)
                continue
            kinds = (
                ["PROMPT_INJECTION"]
                if r["cacheStatus"] == "BLOCKED"
                else r["redactions"]
            )
            for i, kind in enumerate(kinds):
                result.append(
                    dict(
                        id=r["id"] + str(i),
                        requestId=r["id"],
                        timestamp=r["timestamp"],
                        model=r["model"],
                        type=kind,
                        action="BLOCKED" if kind == "PROMPT_INJECTION" else "REDACTED",
                    )
                )
                if len(result) == limit:
                    return result
        return result


def stats(mode, period):
    now = time.time()
    step = 3600 if period in ("today", "24h") else 86400
    start = (
        int(now) // 86400 * 86400
        if period == "today"
        else now - int(period[:-1]) * step
    )
    first = int(start) // step
    buckets = [
        dict(t=iso(i * step), spendUsd=0, savedUsd=0, requests=0, cacheHits=0)
        for i in range(first, int(now) // step + 1)
    ]
    models, latencies, cached = {}, [], []
    blocked = redactions = eligible = 0
    with closing(sqlite3.connect(DB)) as db:
        for ts, model, status, ms, cost, saved, n in db.execute(
            """
          SELECT ts,model,cacheStatus,latencyMs,costUsd,savedUsd,json_array_length(redactions)
          FROM logs WHERE mode=? AND ts BETWEEN ? AND ?""",
            (mode, start, now),
        ):
            b = buckets[int(ts) // step - first]
            m = models.setdefault(model, dict(model=model, requests=0, spendUsd=0))
            m["requests"] += 1
            m["spendUsd"] += cost
            b["requests"] += 1
            b["spendUsd"] += cost
            b["savedUsd"] += saved
            latencies.append(ms)
            redactions += n
            blocked += status == "BLOCKED"
            eligible += status in ("MISS", "HIT")
            if status == "HIT":
                cached.append(ms)
                b["cacheHits"] += 1
    return dict(
        spendUsd=sum(b["spendUsd"] for b in buckets),
        savedUsd=sum(b["savedUsd"] for b in buckets),
        requests=len(latencies),
        cacheHits=len(cached),
        cacheEligible=eligible,
        avgLatencyMs=mean(latencies or [0]),
        cachedLatencyMs=mean(cached or [0]),
        p95LatencyMs=sorted(latencies or [0])[math.ceil(len(latencies) * 0.95) - 1],
        redactions=redactions,
        blocked=blocked,
        timeseries=buckets,
        models=sorted(models.values(), key=lambda m: -m["spendUsd"]),
    )
