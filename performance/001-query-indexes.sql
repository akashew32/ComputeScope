-- Additive Milestone 5 optimization. Run after the initial schema and data import.
-- Keeps every existing table, row and constraint unchanged.
-- Organization-filtered analytical routes can use an index-only scan rather
-- than read all workload rows. Included columns cover Q6, Q7 and Q9 aggregates.
CREATE INDEX IF NOT EXISTS computescope_workload_organization_cover_idx
    ON workload_jobs (organization_id, native_gpu_name)
    INCLUDE (job_type, gpu_request, duration_seconds, worker_count, submit_time_seconds);

-- Native GPU filtering and grouping in Q5; includes all workload-side columns
-- needed to compute count, percentile, distinct organizations and GPU-hours.
CREATE INDEX IF NOT EXISTS computescope_workload_type_cover_idx
    ON workload_jobs (native_gpu_name, job_type)
    INCLUDE (organization_id, gpu_request, duration_seconds);

ANALYZE workload_jobs;
