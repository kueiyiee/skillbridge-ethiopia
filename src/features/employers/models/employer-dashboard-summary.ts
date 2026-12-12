import type { Application, ApplicationStatus, Job } from '@/shared/types';

type SummaryJob = Pick<Job, 'id' | 'title' | 'status' | 'effectiveStatus'>;
type SummaryApplication = Pick<Application, 'jobId' | 'jobSeekerId' | 'status'>;

export interface EmployerDashboardSummary {
  totalJobs: number;
  publishedJobs: number;
  activeJobs: number;
  totalApplications: number;
  uniqueCandidates: number;
  statusCounts: Record<ApplicationStatus, number>;
  topAppliedJobs: Array<{ job: SummaryJob; count: number }>;
}

export function buildEmployerDashboardSummary(
  jobs: readonly SummaryJob[],
  applications: readonly SummaryApplication[],
): EmployerDashboardSummary {
  const statusCounts: Record<ApplicationStatus, number> = {
    APPLIED: 0,
    SCREENING: 0,
    SHORTLISTED: 0,
    TECHNICAL_ASSESSMENT: 0,
    INTERVIEW_SCHEDULED: 0,
    OFFERED: 0,
    HIRED: 0,
    REJECTED: 0,
    WITHDRAWN: 0,
  };
  const applicationCountsByJob = new Map<string, number>();
  const candidateIds = new Set<string>();

  for (const application of applications) {
    statusCounts[application.status] += 1;
    applicationCountsByJob.set(application.jobId, (applicationCountsByJob.get(application.jobId) ?? 0) + 1);
    candidateIds.add(application.jobSeekerId);
  }

  const topAppliedJobs = jobs
    .map((job) => ({ job, count: applicationCountsByJob.get(job.id) ?? 0 }))
    .filter(({ count }) => count > 0)
    .sort((left, right) => right.count - left.count || left.job.title.localeCompare(right.job.title))
    .slice(0, 5);

  return {
    totalJobs: jobs.length,
    publishedJobs: jobs.filter((job) => job.status !== 'DRAFT').length,
    activeJobs: jobs.filter((job) => (job.effectiveStatus || job.status) === 'ACTIVE').length,
    totalApplications: applications.length,
    uniqueCandidates: candidateIds.size,
    statusCounts,
    topAppliedJobs,
  };
}
