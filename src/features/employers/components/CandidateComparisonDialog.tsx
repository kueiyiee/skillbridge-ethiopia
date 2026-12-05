import React, { useEffect, useRef } from 'react';
import type { Application } from '@/shared/types';

interface CandidateComparisonDialogProps {
  applications: Application[];
  onClose: () => void;
}

const sharedValue = (value: string | number | null | undefined) =>
  value === null || value === undefined || value === '' ? 'Not shared' : String(value);

const appliedDate = (value: string) => {
  const date = new Date(value);
  return Number.isNaN(date.valueOf())
    ? 'Not recorded'
    : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(date);
};

export const CandidateComparisonDialog: React.FC<CandidateComparisonDialogProps> = ({ applications, onClose }) => {
  const candidates = applications.slice(0, 4);
  const dialogRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [onClose]);

  if (candidates.length < 2) return null;

  const rows: Array<{ label: string; value: (application: Application) => React.ReactNode }> = [
    { label: 'Applied role', value: (application) => application.jobTitle || 'Not recorded' },
    { label: 'Application stage', value: (application) => application.status.replaceAll('_', ' ') },
    { label: 'Skills match', value: (application) => application.matchScore == null ? 'Not available' : `${application.matchScore}%` },
    { label: 'Headline', value: (application) => application.candidateProfileVisibility === 'PRIVATE' ? 'Not shared' : sharedValue(application.candidateHeadline) },
    { label: 'Experience', value: (application) => application.candidateProfileVisibility === 'PRIVATE' || application.candidateExperienceYears == null ? 'Not shared' : `${application.candidateExperienceYears} years` },
    { label: 'Education', value: (application) => application.candidateProfileVisibility === 'PRIVATE' ? 'Not shared' : sharedValue(application.candidateEducation) },
    { label: 'Location', value: (application) => application.candidateProfileVisibility === 'PRIVATE' ? 'Not shared' : sharedValue(application.candidateCity) },
    { label: 'Skills', value: (application) => application.candidateProfileVisibility === 'PRIVATE' ? 'Not shared' : sharedValue(application.candidateSkills) },
    { label: 'Profile visibility', value: (application) => application.candidateProfileVisibility === 'PRIVATE' ? 'Private' : application.candidateProfileVisibility || 'Not specified' },
    { label: 'Applied on', value: (application) => appliedDate(application.appliedAt) },
  ];

  const handleDialogKeyDown = (event: React.KeyboardEvent<HTMLElement>) => {
    if (event.key !== 'Tab' || !dialogRef.current) return;
    const focusable = Array.from(dialogRef.current.querySelectorAll<HTMLElement>(
      'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
    ));
    if (focusable.length === 0) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/60 p-3 sm:p-6"
      role="presentation"
      onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}
    >
      <section
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="candidate-comparison-title"
        aria-describedby="candidate-comparison-description"
        onKeyDown={handleDialogKeyDown}
        className="flex max-h-[90vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-950"
      >
        <header className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 p-4 dark:border-slate-800 sm:p-5">
          <div>
            <h2 id="candidate-comparison-title" className="text-lg font-bold text-slate-950 dark:text-white">Candidate comparison</h2>
            <p id="candidate-comparison-description" className="mt-1 text-xs text-slate-600 dark:text-slate-400">
              Compare {candidates.length} applicants using recruitment information available to your organisation.
            </p>
          </div>
          <button
            type="button"
            autoFocus
            onClick={onClose}
            className="min-h-10 rounded-lg border border-slate-300 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-600 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-900"
          >
            Close comparison
          </button>
        </header>
        <div className="min-h-0 flex-1 overflow-auto" tabIndex={0} aria-label="Candidate comparison table; scroll horizontally or vertically as needed">
          <table className="min-w-full border-collapse text-left text-xs">
            <caption className="sr-only">Side-by-side comparison of selected job applicants</caption>
            <thead className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-900">
              <tr>
                <th scope="col" className="sticky left-0 min-w-32 border-b border-r border-slate-200 bg-slate-100 p-3 font-bold text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200">Criteria</th>
                {candidates.map((candidate) => (
                  <th key={candidate.id} scope="col" className="min-w-48 border-b border-slate-200 p-3 font-bold text-slate-900 dark:border-slate-800 dark:text-white">
                    <span className="block max-w-56 break-words">{candidate.candidateName || 'Applicant'}</span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.label}>
                  <th scope="row" className="sticky left-0 border-b border-r border-slate-100 bg-white p-3 font-semibold text-slate-600 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300">{row.label}</th>
                  {candidates.map((candidate) => (
                    <td key={candidate.id} className="max-w-64 break-words border-b border-slate-100 p-3 align-top text-slate-800 dark:border-slate-800 dark:text-slate-200">
                      {row.value(candidate)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="border-t border-slate-100 px-4 py-3 text-[11px] leading-5 text-slate-500 dark:border-slate-800 dark:text-slate-400">
          Contact information and cover-note content are intentionally excluded. Private profiles are not exposed through this comparison. “Not shared” means the information is unavailable to this employer. Use this as a human review aid, not an automated hiring decision.
        </p>
      </section>
    </div>
  );
};
