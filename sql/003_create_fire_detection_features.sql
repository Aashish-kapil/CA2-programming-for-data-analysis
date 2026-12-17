CREATE OR REPLACE VIEW public.fire_detection_features AS
WITH observations AS (
    SELECT
        d.*,
        floor(d.latitude * 100)::integer AS cell_lat,
        floor(d.longitude * 100)::integer AS cell_lon,
        (d.acquired_at AT TIME ZONE 'UTC')::date AS detection_day
    FROM public.fire_detections AS d
),
distinct_days AS (
    SELECT DISTINCT cell_lat, cell_lon, detection_day
    FROM observations
),
numbered_days AS (
    SELECT
        *,
        row_number() OVER cell_days AS days_detected_so_far,
        count(*) OVER (PARTITION BY cell_lat, cell_lon) AS total_days_detected
    FROM distinct_days
    WINDOW cell_days AS (PARTITION BY cell_lat, cell_lon ORDER BY detection_day)
),
daily_features AS (
    SELECT
        *,
        -- The difference between the date and its sequence number stays
        -- constant across consecutive dates and changes after a gap.
        row_number() OVER (
            PARTITION BY cell_lat, cell_lon, detection_day - days_detected_so_far::integer
            ORDER BY detection_day
        ) AS consecutive_detection_days
    FROM numbered_days
),
observation_features AS (
    SELECT
        *,
        bright_ti4 - lag(bright_ti4) OVER previous_detection AS brightness_temperature_change,
        extract(epoch FROM (acquired_at - lag(acquired_at) OVER previous_detection))
            / 3600 AS hours_since_previous
    FROM observations
    WINDOW previous_detection AS (
        PARTITION BY cell_lat, cell_lon, source_product, satellite, instrument
        ORDER BY acquired_at, id
    )
)
SELECT
    o.*,
    d.total_days_detected,
    d.days_detected_so_far,
    d.consecutive_detection_days
FROM observation_features AS o
JOIN daily_features AS d USING (cell_lat, cell_lon, detection_day);

-- This code was generated with the help of AI.