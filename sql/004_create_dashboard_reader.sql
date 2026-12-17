-- Run once as the database owner. Set the password separately with
-- the psql command: \password wildfire_dashboard_reader
-- Used for dashboard only, created with the help of AI.
BEGIN;
CREATE ROLE wildfire_dashboard_reader LOGIN;
GRANT CONNECT ON DATABASE wildfire_intelligence TO wildfire_dashboard_reader;
GRANT USAGE ON SCHEMA public TO wildfire_dashboard_reader;
GRANT SELECT ON public.fire_detections, public.pipeline_runs,
                public.fire_detection_features TO wildfire_dashboard_reader;
COMMIT;
