"""Read-only dashboard for the wildfire ingestion pipeline."""

import logging
import os
from pathlib import Path
from typing import Annotated, Literal

import psycopg
from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, Query
from fastapi.encoders import jsonable_encoder
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from psycopg.rows import dict_row

load_dotenv()
logger = logging.getLogger(__name__)
static_dir = Path(__file__).with_name("static")

app = FastAPI(title="Wildfire Intelligence")
app.mount("/static", StaticFiles(directory=static_dir), name="static")

TABLE_QUERIES = {
    "detections": """
        SELECT id, acquired_at, latitude, longitude, satellite, source_product,
               bright_ti4, bright_ti5, frp, confidence, daynight
        FROM public.fire_detections
        WHERE (%(before)s::bigint IS NULL OR id < %(before)s)
        ORDER BY id DESC LIMIT %(limit)s
    """,
    "features": """
        SELECT id, acquired_at, latitude, longitude, bright_ti4,
               total_days_detected, days_detected_so_far, consecutive_detection_days,
               brightness_temperature_change, hours_since_previous
        FROM public.fire_detection_features
        WHERE (%(before)s::bigint IS NULL OR id < %(before)s)
        ORDER BY id DESC LIMIT %(limit)s
    """,
    "runs": """
        SELECT id, source_product, requested_area, request_start, request_end,
               started_at, finished_at, status, records_received, records_inserted,
               records_skipped
        FROM public.pipeline_runs
        WHERE (%(before)s::bigint IS NULL OR id < %(before)s)
        ORDER BY id DESC LIMIT %(limit)s
    """,
}


@app.get("/", include_in_schema=False)
def dashboard() -> FileResponse:
    return FileResponse(static_dir / "index.html")


@app.get("/healthz")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/api/tables/{dataset}")
def table(
    dataset: Literal["detections", "features", "runs"],
    before: Annotated[int | None, Query(ge=1, le=9223372036854775807)] = None,
    limit: Annotated[int, Query(ge=1, le=100)] = 25,
):
    database_url = os.getenv("DASHBOARD_DATABASE_URL")
    if not database_url:
        raise HTTPException(503, "Dashboard database is not configured.")

    try:
        with psycopg.connect(
            database_url,
            sslmode="require",
            connect_timeout=5,
            options="-c default_transaction_read_only=on -c statement_timeout=12000",
            row_factory=dict_row,
        ) as connection:
            rows = connection.execute(
                TABLE_QUERIES[dataset], {"before": before, "limit": limit + 1}
            ).fetchall()
    except psycopg.Error as error:
        logger.warning("Dashboard query failed for %s (%s)", dataset, type(error).__name__)
        raise HTTPException(503, "Database temporarily unavailable.") from None

    page = rows[:limit]
    return jsonable_encoder({
        "rows": page,
        "next_before": str(page[-1]["id"]) if len(rows) > limit else None,
    })
