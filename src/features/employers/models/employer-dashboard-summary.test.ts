import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { ApplicationStatus, Job } from '@/shared/types';
import { buildEmployerDashboardSummary } from './employer-dashboard-summary';

const job = (id: string, title: string, status: Job['status'], effectiveStatus?: Job['effectiveStatus']) => ({
  id,
  title,
  status,
  effectiveStatus,
});

const application = (id: string, jobId: string, jobSeekerId: string, status: ApplicationStatus) => ({
  id,
  jobId,
  jobSeekerId,
  status,
});

describe('employer executive dashboard summary', () => {
  it('counts current jobs and application stages from supplied organization records', () => {
    const jobs = [
      job('j1', 'Accountant', 'ACTIVE'),
      job('j2', 'Project Manager', 'ACTIVE', 'EXPIRED'),
      job('j3', 'Teacher', 'DRAFT'),
      job('j4', 'Nurse', 'PAUSED'),
    ];
    const applications = [
      application('a1', 'j1', 'c1', 'APPLIED'),
      application('a2', 'j1', 'c2', 'SCREENING'),
      application('a3', 'j2', 'c1', 'HIRED'),
      application('a4', 'j4', 'c3', 'SHORTLISTED'),
    ];

    const summary = buildEmployerDashboardSummary(jobs, applications);

    assert.equal(summary.totalJobs, 4);
    assert.equal(summary.publishedJobs, 3);
    assert.equal(summary.activeJobs, 1);
    assert.equal(summary.totalApplications, 4);
    assert.equal(summary.uniqueCandidates, 3);
    assert.equal(summary.statusCounts.APPLIED, 1);
    assert.equal(summary.statusCounts.HIRED, 1);
    assert.deepEqual(summary.topAppliedJobs.map(({ job: item, count }) => [item.title, count]), [
      ['Accountant', 2],
      ['Nurse', 1],
      ['Project Manager', 1],
    ]);
  });

  it('does not fabricate application or vacancy performance for empty records', () => {
    const summary = buildEmployerDashboardSummary([], []);

    assert.equal(summary.totalJobs, 0);
    assert.equal(summary.totalApplications, 0);
    assert.equal(summary.uniqueCandidates, 0);
    assert.equal(summary.statusCounts.APPLIED, 0);
    assert.deepEqual(summary.topAppliedJobs, []);
  });
});
