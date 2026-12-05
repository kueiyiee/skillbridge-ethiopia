import { useCallback, useEffect, useRef, useState } from 'react';
import { jobDiscoveryRepository, type JobSearchFilters } from '@/src/features/jobs/models/job-discovery.repository';
import type { Job } from '@/shared/types';

/**
 * ViewModel for the public job-discovery experience.
 *
 * Owns presentation state and asynchronous orchestration while delegating
 * data access to the feature repository. Request sequencing prevents stale
 * responses from overwriting newer searches or refreshes.
 */
export function useJobDiscoveryViewModel() {
  const [jobs, setJobs] = useState<Job[]>([]);
  const [jobsLoading, setJobsLoading] = useState(true);
  const [jobsError, setJobsError] = useState<string | null>(null);
  const [searchResults, setSearchResults] = useState<Job[] | null>(null);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searchParams, setSearchParams] = useState<JobSearchFilters>({});
  const requestSequence = useRef(0);

  const refreshJobs = useCallback(async () => {
    const requestId = ++requestSequence.current;
    setJobsLoading(true);
    setJobsError(null);
    try {
      const result = await jobDiscoveryRepository.findAll();
      if (requestId === requestSequence.current) setJobs(result);
    } catch {
      if (requestId === requestSequence.current) {
        setJobsError('Open opportunities could not be loaded. Please try again.');
      }
    } finally {
      if (requestId === requestSequence.current) setJobsLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshJobs();
    return () => {
      requestSequence.current += 1;
    };
  }, [refreshJobs]);

  const searchJobs = useCallback(async (input: JobSearchFilters): Promise<boolean> => {
    const filters: JobSearchFilters = {
      q: input.q?.trim() || undefined,
      city: input.city && input.city !== 'All' ? input.city : undefined,
    };
    const requestId = ++requestSequence.current;
    setSearchParams(filters);
    setSearchResults(null);
    setSearchError(null);
    setSearchLoading(true);

    try {
      const result = await jobDiscoveryRepository.findAll(filters);
      if (requestId !== requestSequence.current) return false;
      setSearchResults(result);
      return true;
    } catch {
      if (requestId === requestSequence.current) {
        setSearchError('Job search is temporarily unavailable. Please try again.');
      }
      return false;
    } finally {
      if (requestId === requestSequence.current) setSearchLoading(false);
    }
  }, []);

  const clearSearch = useCallback(() => {
    requestSequence.current += 1;
    setSearchParams({});
    setSearchResults(null);
    setSearchError(null);
    setSearchLoading(false);
  }, []);

  return {
    jobs,
    jobsLoading,
    jobsError,
    searchResults,
    searchLoading,
    searchError,
    searchParams,
    refreshJobs,
    searchJobs,
    clearSearch,
  };
}
