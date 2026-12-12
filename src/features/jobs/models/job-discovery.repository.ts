import type { Job } from '@/shared/types';
import { api } from '@/src/services/api-client';
import { normalizeJobSearchFilters, type JobSearchFilters } from './job-search.filters';

export type { JobSearchFilters } from './job-search.filters';

/** Feature-owned data-access boundary for public job discovery. */
export const jobDiscoveryRepository = {
  findAll(filters?: JobSearchFilters): Promise<Job[]> {
    return api.getJobs(normalizeJobSearchFilters(filters));
  },
  findPage(filters?: JobSearchFilters, page = 1, pageSize = 10) {
    return api.getJobPage({
      ...(normalizeJobSearchFilters(filters) ?? {}),
      page,
      pageSize,
    });
  },
};
