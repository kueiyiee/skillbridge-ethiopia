import type { AdminReportType } from '@/src/services/api-client';

export const adminReportDefinitions: Record<AdminReportType, {
  label: string;
  category: string;
  description: string;
  fields: Array<{ key: string; label: string }>;
}> = {
  'platform-overview': {
    label: 'Platform Summary',
    category: 'Platform overview',
    description: 'Current platform totals and activity counts for the selected reporting period.',
    fields: [{ key: 'activity', label: 'Activity' }, { key: 'count', label: 'Records' }],
  },
  'employer-verification': {
    label: 'Employer Verification',
    category: 'Users and employers',
    description: 'Verification submissions, organization details, decisions, and reviewer notes.',
    fields: [
      { key: 'companyName', label: 'Organization' }, { key: 'industry', label: 'Industry' },
      { key: 'city', label: 'City' }, { key: 'contactEmail', label: 'Contact email' },
      { key: 'status', label: 'Status' }, { key: 'createdAt', label: 'Submitted at' },
      { key: 'reviewedAt', label: 'Decision at' }, { key: 'reviewerName', label: 'Reviewed by' },
      { key: 'reviewNotes', label: 'Decision reason' },
    ],
  },
  'user-management': {
    label: 'User Management',
    category: 'Users and employers',
    description: 'Account names, email, role, account status, and registration date.',
    fields: [
      { key: 'fullName', label: 'Name' }, { key: 'email', label: 'Email' },
      { key: 'role', label: 'Role' }, { key: 'status', label: 'Account status' },
      { key: 'createdAt', label: 'Registered at' },
    ],
  },
  'jobs-moderation': {
    label: 'Job Listings and Moderation',
    category: 'Recruitment',
    description: 'Job listings, employer approval, effective posting status, deadlines, and applicant totals.',
    fields: [
      { key: 'title', label: 'Job title' }, { key: 'companyName', label: 'Employer' },
      { key: 'jobType', label: 'Job type' }, { key: 'storedStatus', label: 'Stored status' },
      { key: 'effectiveStatus', label: 'Effective status' }, { key: 'employerStatus', label: 'Employer approval' },
      { key: 'deadline', label: 'Deadline' }, { key: 'createdAt', label: 'Posted at' },
      { key: 'applicantsCount', label: 'Applicants' },
    ],
  },
  applications: {
    label: 'Applications and Recruitment Pipeline',
    category: 'Recruitment',
    description: 'Application stage and job information; candidate identity and profile data are excluded.',
    fields: [
      { key: 'jobTitle', label: 'Job title' }, { key: 'companyName', label: 'Employer' },
      { key: 'jobType', label: 'Job type' }, { key: 'city', label: 'City' },
      { key: 'status', label: 'Application status' }, { key: 'appliedAt', label: 'Applied at' },
      { key: 'matchScore', label: 'Match score (%)' },
    ],
  },
  'audit-activity': {
    label: 'Administrative Audit Logs',
    category: 'Governance and operations',
    description: 'Administrative event metadata without free-form details, credentials, or session identifiers.',
    fields: [
      { key: 'createdAt', label: 'Timestamp' }, { key: 'actorName', label: 'Actor' },
      { key: 'actorRole', label: 'Actor role' }, { key: 'action', label: 'Event type' },
      { key: 'entityType', label: 'Target type' }, { key: 'entityId', label: 'Target ID' },
      { key: 'outcome', label: 'Outcome' },
    ],
  },
  'system-health': {
    label: 'System Health',
    category: 'Governance and operations',
    description: 'A point-in-time health and migration status summary; sensitive infrastructure details are omitted.',
    fields: [
      { key: 'component', label: 'Component' }, { key: 'status', label: 'Status' },
      { key: 'detail', label: 'Details' },
    ],
  },
  'ai-integration-usage': {
    label: 'AI Nexus and Integration Usage',
    category: 'Governance and operations',
    description: 'In-memory provider status and usage counters since the backend started.',
    fields: [
      { key: 'provider', label: 'Provider' }, { key: 'configured', label: 'Configured' },
      { key: 'availability', label: 'Availability' }, { key: 'model', label: 'Model' },
      { key: 'requests', label: 'Requests' }, { key: 'fallbacks', label: 'Fallbacks' },
      { key: 'failures', label: 'Failures' }, { key: 'averageLatencyMs', label: 'Average latency (ms)' },
    ],
  },
};

export type ReportDatePreset = 'all' | 'today' | 'last-7-days' | 'last-30-days' | 'this-month' | 'previous-month' | 'this-year' | 'custom';

export function formatReportDate(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function getReportDateRange(preset: Exclude<ReportDatePreset, 'custom'>): { startDate: string; endDate: string } {
  const today = new Date();
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const end = new Date(start);
  if (preset === 'today') return { startDate: formatReportDate(start), endDate: formatReportDate(end) };
  if (preset === 'last-7-days') start.setDate(start.getDate() - 6);
  if (preset === 'last-30-days') start.setDate(start.getDate() - 29);
  if (preset === 'this-month') start.setDate(1);
  if (preset === 'previous-month') {
    start.setMonth(start.getMonth() - 1, 1);
    end.setDate(0);
  }
  if (preset === 'this-year') {
    start.setMonth(0, 1);
  }
  return { startDate: formatReportDate(start), endDate: formatReportDate(end) };
}
