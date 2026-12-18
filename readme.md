# Wildfire Intelligence

Wildfire Intelligence is a data pipeline and dashboard for satellite-detected fire activity. It collects near-real-time observations from NASA FIRMS, validates them in Python, and stores them in Azure Database for PostgreSQL. A FastAPI dashboard on Render displays the stored detections, calculated features, and ingestion history.

[Live dashboard](https://wildfire-intelligence-dashboard.onrender.com/) · [GitHub Actions runs](https://github.com/Aashish-kapil/CA2-programming-for-data-analysis/actions/workflows/wildfire-pipeline.yml)

## Data source and coverage

The pipeline uses the NASA FIRMS NOAA-21 VIIRS near-real-time product (`VIIRS_NOAA21_NRT`). Each run makes one Area API request for three UTC calendar days, ending on the UTC date of the run. The current bounding box is `-10.0,29.0,46.0,53.0` in west, south, east, north order. It covers the Mediterranean study area, Ukraine, part of western Russia, and portions of neighboring countries. Earlier runs used a smaller bounding box, so geographic coverage varies across the stored history. [NASA FIRMS Area API](https://firms.modaps.eosdis.nasa.gov/api/area/)

## Production pipeline

1. **Schedule.** GitHub Actions is scheduled daily at 06:17 and 10:47 UTC and supports manual runs from `main`. The workflow signs in to Azure using OpenID Connect, temporarily allows the runner's IP through the PostgreSQL firewall, and attempts to remove that rule at the end of the job. [Workflow configuration](.github/workflows/wildfire-pipeline.yml)
2. **Fetch and validate.** The pipeline downloads the FIRMS CSV, checks the expected columns, converts numeric fields, combines the acquisition date and time into a UTC timestamp, and validates the observations. [Pipeline entry point](scripts/run_pipeline.py) · [FIRMS fetcher](scripts/fetch_firms_recent.py) · [Transformation and validation](scripts/inspect_firms_data.py)
3. **Load and log.** The loader inserts observations into PostgreSQL. A unique constraint on the source product, satellite, instrument, acquisition timestamp, latitude, and longitude allows overlapping request windows to skip detections already stored. The pipeline records each request's date range, status, and counts of received, inserted, and skipped rows for successful runs. [Database loader](scripts/load_firms_data.py) · [Database definitions](sql)
4. **Serve.** FastAPI queries Azure PostgreSQL through a read-only account. The dashboard has paginated views for fire detections, detection features, and pipeline runs. [FastAPI backend](dashboard/main.py) · [Dashboard frontend](dashboard/static)

## Database and calculated features

| PostgreSQL object | Purpose |
| --- | --- |
| `public.fire_detections` | Validated FIRMS observations, including coordinates, acquisition time, brightness temperature, fire radiative power, and confidence. |
| `public.pipeline_runs` | Requested area and dates, execution timestamps, status, and ingestion counts. |
| `public.fire_detection_features` | SQL view that returns stored observations with features calculated from the available database history at query time. |

| Feature | Meaning |
| --- | --- |
| `total_days_detected` | Distinct UTC dates with at least one observation in the 0.01° grid cell across the stored history. |
| `days_detected_so_far` | Distinct detection dates in the cell up to and including the observation date. |
| `consecutive_detection_days` | Current streak of successive UTC dates with detections in the cell, ending on the observation date. |
| `brightness_temperature_change` | Current `bright_ti4` minus the previous reading in the same grid cell, source product, satellite, and instrument, in kelvins. |
| `hours_since_previous` | Hours since the previous comparable observation. |

A cell can contain several fires, and a gap in detections can reflect a gap in satellite observations. The day counts measure observed activity. Temperature-change values can be blank when the comparison is unavailable. Observations sharing an acquisition timestamp can have a zero-hour interval. [Feature view SQL](sql/003_create_fire_detection_features.sql)

## Deployment

Azure PostgreSQL stores the production data. The SQL files under `sql/` define the two tables, the feature view, and the dashboard reader role. GitHub Actions uses repository secrets for Azure authentication, the FIRMS key, and the ingestion database connection. Render uses the `DASHBOARD_DATABASE_URL` environment variable for its read-only database connection. [Render Blueprint](render.yaml) · [Deployment guide](dashboard/DEPLOY.md)

GPT chat link - https://chatgpt.com/s/cx_6b2534472db0819182444aef774aba75s