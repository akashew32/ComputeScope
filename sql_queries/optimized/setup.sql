-- Run as the database owner, after the normal data imports. Base tables stay normalized.
-- This summary must be refreshed after workload_jobs changes (see refresh.sql).
CREATE MATERIALIZED VIEW IF NOT EXISTS workload_demand_summary AS
SELECT organization_id, native_gpu_name,
       COUNT(*) AS jobs,
       SUM(gpu_request * duration_seconds / 3600.0) AS gpu_hours
FROM workload_jobs
GROUP BY organization_id, native_gpu_name
WITH NO DATA;

CREATE UNIQUE INDEX IF NOT EXISTS workload_demand_summary_key
    ON workload_demand_summary (organization_id, native_gpu_name);

-- Allows an organization's allocation queue to be read in priority/time order.
CREATE INDEX IF NOT EXISTS workload_jobs_allocation_queue_idx
    ON workload_jobs (organization_id,
        (CASE WHEN job_type = 'HP' THEN 0 ELSE 1 END), submit_time_seconds, job_id)
    INCLUDE (native_gpu_name, gpu_request, duration_seconds);
