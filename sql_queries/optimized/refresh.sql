-- Run after importing or changing workload jobs. Rental prices and GPU mappings
-- are joined live by the optimized queries and do not need a summary refresh.
REFRESH MATERIALIZED VIEW workload_demand_summary;
ANALYZE workload_demand_summary;
ANALYZE workload_jobs;
