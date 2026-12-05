import { useCallback, useEffect, useRef, useState } from 'react';
import { jobDiscoveryRepository, type JobSearchFilters } from '@/src/features/jobs/models/job-discovery.repository';
import type { Job } from '@/shared/types';

/**
 * ViewModel for the public job-discovery experience.
 *
 * Owns presentation state and asynchronous orchestration while delegating
 * data access to the feature repository. Independent request sequencing prevents stale list or search responses from overwriting newer results.
 */
export function useJobDiscoveryViewModel() {
  const [jobs, setJobs] = useState<Job[]>([]);
  const [jobsLoading, setJobsLoading] = useState(true);
  const [jobsError, setJobsError] = useState<string | null>(null);
  const [searchResults, setSearchResults] = useState<Job[] | null>(null);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searchParams, setSearchParams] = useState<JobSearchFilters>({});
  const jobsRequestSequence = useRef(0);
  const searchRequestSequence = useRef(0);

  const refreshJobs = useCallback(async () => {
    const requestId = ++jobsRequestSequence.current;
    setJobsLoading(true);
    setJobsError(null);
    try {
      const result = await jobDiscoveryRepository.findAll();
      if (requestId === jobsRequestSequence.current) setJobs(result);
    } catch {
      if (requestId === jobsRequestSequence.current) {
        setJobsError('Open opportunities could not be loaded. Please try again.');
      }
    } finally {
      if (requestId === jobsRequestSequence.current) setJobsLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshJobs();
    return () => {
      jobsRequestSequence.current += 1;
    };
  }, [refreshJobs]);

  const searchJobs = useCallback(async (input: JobSearchFilters): Promise<boolean> => {
    const filters: JobSearchFilters = {
      q: input.q?.trim() || undefined,
      city: input.city && input.city !== 'All' ? input.city : undefined,
    };
    const requestId = ++searchRequestSequence.current;
    setSearchParams(filters);
    setSearchResults(null);
    setSearchError(null);
    setSearchLoading(true);

    try {
      const result = await jobDiscoveryRepository.findAll(filters);
      if (requestId !== searchRequestSequence.current) return false;
      setSearchResults(result);
      return true;
    } catch {
      if (requestId === searchRequestSequence.current) {
        setSearchError('Job search is temporarily unavailable. Please try again.');
      }
      return false;
    } finally {
      if (requestId === searchRequestSequence.current) setSearchLoading(false);
    }
  }, []);

  const clearSearch = useCallback(() => {
    searchRequestSequence.current += 1;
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
