import { useCallback, useEffect, useRef, useState } from 'react';
import { jobDiscoveryRepository, type JobSearchFilters } from '@/src/features/jobs/models/job-discovery.repository';
import { normalizeJobSearchFilters } from '@/src/features/jobs/models/job-search.filters';
import type { Job } from '@/shared/types';

/**
 * Presentation state and asynchronous orchestration for public job discovery.
 * HTTP transport details remain inside the repository/API-client boundary.
 */
export function useJobDiscoveryViewModel() {
  const [jobs, setJobs] = useState<Job[]>([]);
  const [jobsTotalCount, setJobsTotalCount] = useState(0);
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
      const result = await jobDiscoveryRepository.findPage();
      if (requestId === jobsRequestSequence.current) {
        setJobs(result.data);
        setJobsTotalCount(result.count);
      }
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
      searchRequestSequence.current += 1;
    };
  }, [refreshJobs]);

  const searchJobs = useCallback(async (input: JobSearchFilters): Promise<boolean> => {
    const filters = normalizeJobSearchFilters(input) ?? {};
    const requestId = ++searchRequestSequence.current;
    setSearchParams(filters);
    setSearchResults(null);
    setSearchError(null);
    setSearchLoading(true);

    try {
      const result = await jobDiscoveryRepository.findPage(filters);
      if (requestId !== searchRequestSequence.current) return false;
      setSearchResults(result.data);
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
    jobsTotalCount,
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
