export interface JobSearchFilters {
  q?: string;
  city?: string;
  type?: string;
  skill?: string;
  minSalary?: number;
}

/** Normalise public job-search input before it crosses the API boundary. */
export function normalizeJobSearchFilters(
  filters?: JobSearchFilters,
): JobSearchFilters | undefined {
  if (!filters) return undefined;

  const city = filters.city?.trim();
  const normalized: JobSearchFilters = {
    q: filters.q?.trim() || undefined,
    city: city && city !== 'All' ? city : undefined,
    type: filters.type?.trim() || undefined,
    skill: filters.skill?.trim() || undefined,
    minSalary: filters.minSalary !== undefined && Number.isFinite(filters.minSalary)
      ? filters.minSalary
      : undefined,
  };

  return Object.values(normalized).some((value) => value !== undefined)
    ? normalized
    : undefined;
}
