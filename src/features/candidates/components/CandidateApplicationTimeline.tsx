import React, { useEffect, useMemo, useState } from 'react';
import { api, type ApplicationMessage } from '@/src/services/api-client';
import type { ApplicationStatus } from '@/shared/types';

export interface CandidateApplicationTimelineEvent {
  id: string;
  label: string;
  detail: string;
  date: string;
  dueAt: string | null;
  actionStatus: ApplicationMessage['actionStatus'];
  kind: ApplicationMessage['kind'];
  eventDocumentId?: string | null;
}

interface CandidateApplicationTimelineViewProps {
  appliedAt: string;
  currentStatus: ApplicationStatus;
  events: CandidateApplicationTimelineEvent[];
  loading?: boolean;
  error?: string | null;
}

const dateLabel = (value: string) => {
  const date = new Date(value);
  return Number.isNaN(date.valueOf()) ? 'Date unavailable' : date.toLocaleString();
};

export const CandidateApplicationTimelineView: React.FC<CandidateApplicationTimelineViewProps> = ({
  appliedAt,
  currentStatus,
  events,
  loading = false,
  error = null,
}) => (
  <section className="mt-4 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-950" aria-label="Application progress timeline">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h4 className="text-sm font-bold text-slate-900 dark:text-white">Application progress</h4>
      <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
        Current stage: {currentStatus.replaceAll('_', ' ').toLowerCase()}
      </span>
    </div>
    {loading && <p role="status" className="mt-3 text-xs text-slate-500">Loading recorded application events…</p>}
    {error && <p role="alert" className="mt-3 text-xs text-rose-700 dark:text-rose-300">{error}</p>}
    {!loading && !error && (
      <ol className="mt-4 space-y-3">
        <li className="relative flex gap-3">
          <span className="mt-1 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-[10px] font-bold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200" aria-hidden="true">✓</span>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-slate-900 dark:text-white">Application submitted</p>
            <time dateTime={appliedAt} className="mt-0.5 block text-[11px] text-slate-500 dark:text-slate-400">{dateLabel(appliedAt)}</time>
          </div>
        </li>
        {events.map((event) => (
          <li key={event.id} className="flex gap-3">
            <span className="mt-1 h-6 w-6 shrink-0 rounded-full border-2 border-cyan-600 bg-cyan-50 dark:bg-cyan-950" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-slate-900 dark:text-white">{event.label}</p>
              <p className="mt-0.5 whitespace-pre-wrap break-words text-xs leading-5 text-slate-600 dark:text-slate-300">{event.detail}</p>
              {event.dueAt && <p className="mt-1 text-xs font-medium text-cyan-800 dark:text-cyan-200">Scheduled for {dateLabel(event.dueAt)}</p>}
              {event.kind === 'INTERVIEW_INVITATION' && event.actionStatus !== 'NONE' && event.actionStatus !== 'PENDING' && (
                <p className="mt-1 text-xs font-semibold text-slate-600 dark:text-slate-300">Invitation {event.actionStatus.toLowerCase()}</p>
              )}
              {event.eventDocumentId && <a href={`/api/recruitment-events/documents/${encodeURIComponent(event.eventDocumentId)}/download`} className="mt-1 inline-block text-xs font-semibold text-cyan-800 underline dark:text-cyan-200">Download official invitation</a>}
              <time dateTime={event.date} className="mt-1 block text-[11px] text-slate-500 dark:text-slate-400">{dateLabel(event.date)}</time>
            </div>
          </li>
        ))}
        {events.length === 0 && <li className="text-xs text-slate-500 dark:text-slate-400">No additional status changes or interview events have been recorded yet.</li>}
      </ol>
    )}
    <p className="mt-3 border-t border-slate-100 pt-3 text-[10px] leading-4 text-slate-500 dark:border-slate-800 dark:text-slate-400">
      This timeline uses recorded application messages and invitations. It does not infer missing status-change dates.
    </p>
  </section>
);

/** Fetches persisted application events; ordinary private chat messages are excluded. */
export const CandidateApplicationTimeline: React.FC<{
  applicationId: string;
  appliedAt: string;
  currentStatus: ApplicationStatus;
}> = ({ applicationId, appliedAt, currentStatus }) => {
  const [messages, setMessages] = useState<ApplicationMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    api.getCandidateConversation(applicationId).then((conversation) => {
      if (active) setMessages(conversation.messages);
    }).catch((failure: unknown) => {
      if (active) setError(failure instanceof Error ? failure.message : 'Application history could not be loaded.');
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [applicationId]);

  const events = useMemo(() => messages
    .filter((message) => ['APPLICATION_UPDATE', 'SHORTLISTED', 'INTERVIEW_INVITATION', 'INFORMATION_REQUEST', 'ASSESSMENT_REQUEST'].includes(message.kind))
    .map((message) => ({
      id: message.id,
      label: message.kind === 'APPLICATION_UPDATE' ? 'Application status update'
        : message.kind === 'SHORTLISTED' ? 'Shortlisted'
          : message.kind === 'INTERVIEW_INVITATION' ? 'Interview invitation'
            : message.kind === 'INFORMATION_REQUEST' ? 'Information requested'
              : 'Assessment requested',
      detail: message.subject || message.body,
      date: message.createdAt,
      dueAt: message.dueAt,
      actionStatus: message.actionStatus,
      kind: message.kind,
      eventDocumentId: message.eventDocumentId,
    }))
    .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()), [messages]);

  return <CandidateApplicationTimelineView appliedAt={appliedAt} currentStatus={currentStatus} events={events} loading={loading} error={error} />;
};
