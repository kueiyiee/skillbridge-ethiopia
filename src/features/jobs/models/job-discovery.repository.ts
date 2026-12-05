import type { Job } from '@/shared/types';
import { api } from '@/src/services/api-client';

export interface JobSearchFilters {
  q?: string;
  city?: string;
  type?: string;
  skill?: string;
  minSalary?: number;
}

/**
 * Feature-owned data-access boundary for job discovery.
 * Keep HTTP details in the shared API client; the ViewModel depends on this
 * repository contract rather than on transport implementation details.
 */
export const jobDiscoveryRepository = {
  findAll(filters?: JobSearchFilters): Promise<Job[]> {
    return api.getJobs(filters);
  },
};
