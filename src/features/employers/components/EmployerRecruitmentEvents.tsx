import React, { useEffect, useMemo, useState } from 'react';
import { Calendar, Download, Plus, X } from 'lucide-react';
import type { Application } from '@/shared/types';
import { api, type RecruitmentEvent, type RecruitmentEventAnalytics } from '@/src/services/api-client';

interface EmployerRecruitmentEventsProps {
  applications: Application[];
  isVerified: boolean;
  onApplicationsUpdated: () => Promise<void>;
}

type EventForm = {
  eventType: RecruitmentEvent['eventType'];
  title: string;
  startsAt: string;
  endsAt: string;
  timeZone: string;
  location: string;
  instructions: string;
};

const localInputValue = (date: Date) => new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
const emptyForm = (): EventForm => ({
  eventType: 'INTERVIEW',
  title: '',
  startsAt: localInputValue(new Date(Date.now() + 24 * 60 * 60 * 1000)),
  endsAt: '',
  timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Africa/Addis_Ababa',
  location: '',
  instructions: '',
});
const eventDateLabel = (value: string, timeZone: string) => {
  const date = new Date(value);
  return Number.isNaN(date.valueOf())
    ? 'Date unavailable'
    : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short', timeZone }).format(date);
};

export const EmployerRecruitmentEvents: React.FC<EmployerRecruitmentEventsProps> = ({
  applications,
  isVerified,
  onApplicationsUpdated,
}) => {
  const [events, setEvents] = useState<RecruitmentEvent[]>([]);
  const [analytics, setAnalytics] = useState<RecruitmentEventAnalytics | null>(null);
  const [form, setForm] = useState<EventForm>(emptyForm);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [editingEvent, setEditingEvent] = useState<RecruitmentEvent | null>(null);
  const [requestId, setRequestId] = useState<string | null>(null);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const refreshEvents = async () => {
    setError(null);
    const [eventsResult, analyticsResult] = await Promise.allSettled([
      api.getEmployerRecruitmentEvents(),
      api.getEmployerRecruitmentEventAnalytics(),
    ]);
    if (eventsResult.status === 'fulfilled') setEvents(eventsResult.value);
    if (analyticsResult.status === 'fulfilled') setAnalytics(analyticsResult.value);
    if (eventsResult.status === 'rejected' || analyticsResult.status === 'rejected') {
      const failure = eventsResult.status === 'rejected' ? eventsResult.reason : analyticsResult.status === 'rejected' ? analyticsResult.reason : null;
      setError(failure instanceof Error ? failure.message : 'Recruitment event data could not be loaded.');
    }
    setLoading(false);
  };

  useEffect(() => {
    if (!isVerified) {
      setLoading(false);
      return;
    }
    let active = true;
    setLoading(true);
    Promise.allSettled([api.getEmployerRecruitmentEvents(), api.getEmployerRecruitmentEventAnalytics()]).then(([eventsResult, analyticsResult]) => {
      if (!active) return;
      if (eventsResult.status === 'fulfilled') setEvents(eventsResult.value);
      if (analyticsResult.status === 'fulfilled') setAnalytics(analyticsResult.value);
      if (eventsResult.status === 'rejected' || analyticsResult.status === 'rejected') {
        const failure = eventsResult.status === 'rejected' ? eventsResult.reason : analyticsResult.status === 'rejected' ? analyticsResult.reason : null;
        setError(failure instanceof Error ? failure.message : 'Recruitment event data could not be loaded.');
      }
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [isVerified]);

  const selectableApplications = useMemo(() => applications.filter((application) =>
    !['REJECTED', 'WITHDRAWN', 'HIRED', 'OFFERED'].includes(application.status),
  ), [applications]);
  const selectedApplications = useMemo(
    () => selectableApplications.filter((application) => selectedIds.includes(application.id)),
    [selectableApplications, selectedIds],
  );
  const invitedCount = analytics?.totalInvitations ?? 0;
  const acceptedCount = analytics?.acceptedInvitations ?? 0;
  const pendingCount = analytics?.pendingInterviewResponses ?? 0;
  const activeEventCount = analytics?.scheduledEvents ?? 0;
  const updateForm = (key: keyof EventForm, value: string) => {
    setForm((current) => ({ ...current, [key]: value }));
    setRequestId(null);
    setError(null);
    setSuccess(null);
  };

  const startEditing = (event: RecruitmentEvent) => {
    setEditingEvent(event);
    setForm({
      eventType: event.eventType,
      title: event.title,
      startsAt: localInputValue(new Date(event.startsAt)),
      endsAt: event.endsAt ? localInputValue(new Date(event.endsAt)) : '',
      timeZone: event.timeZone,
      location: event.location || '',
      instructions: event.instructions || '',
    });
    setSelectedIds([]);
    setRequestId(null);
    setSuccess(null);
  };

  const resetForm = () => {
    setEditingEvent(null);
    setForm(emptyForm());
    setSelectedIds([]);
    setRequestId(null);
    setReviewOpen(false);
  };

  const submitEvent = async () => {
    if (!form.title.trim() || !form.startsAt || (!editingEvent && selectedIds.length === 0)) return;
    const currentRequestId = requestId || globalThis.crypto.randomUUID();
    setRequestId(currentRequestId);
    setSaving(true);
    setError(null);
    setSuccess(null);
    try {
      const payload = {
        requestId: currentRequestId,
        title: form.title.trim(),
        startsAt: new Date(form.startsAt).toISOString(),
        ...(form.endsAt ? { endsAt: new Date(form.endsAt).toISOString() } : {}),
        timeZone: form.timeZone,
        ...(form.location.trim() ? { location: form.location.trim() } : {}),
        ...(form.instructions.trim() ? { instructions: form.instructions.trim() } : {}),
      };
      const result = editingEvent
        ? await api.updateEmployerRecruitmentEvent(editingEvent.id, payload)
        : await api.createEmployerRecruitmentEvent({
            ...payload,
            eventType: form.eventType,
            applicationIds: selectedIds,
          });
      setSuccess(`${result.duplicate ? 'This event action was already completed' : editingEvent ? 'Event updated' : 'Event scheduled'}; ${result.recipientCount} applicant${result.recipientCount === 1 ? '' : 's'} notified and invitation${result.recipientCount === 1 ? '' : 's'} issued.`);
      resetForm();
      await refreshEvents();
      try {
        await onApplicationsUpdated();
      } catch {
        setError('The event was saved, but application data could not refresh. Reload the workspace to see current stages.');
      }
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'The recruitment event could not be saved.');
    } finally {
      setSaving(false);
    }
  };

  const cancelEvent = async (event: RecruitmentEvent) => {
    const confirmed = window.confirm(`Cancel “${event.title}” and notify ${event.participantCount} applicant${event.participantCount === 1 ? '' : 's'}? Issued invitations will be marked revoked.`);
    if (!confirmed) return;
    setSaving(true);
    setError(null);
    setSuccess(null);
    try {
      const result = await api.cancelEmployerRecruitmentEvent(event.id);
      setSuccess(`${result.duplicate ? 'This event was already cancelled' : 'Event cancelled'}; ${result.recipientCount} applicant${result.recipientCount === 1 ? '' : 's'} notified.`);
      await refreshEvents();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'The event could not be cancelled.');
    } finally {
      setSaving(false);
    }
  };

  if (!isVerified) {
    return <p className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-100">Event scheduling and invitation documents are available after organization verification.</p>;
  }

  return (
    <section className="space-y-5" aria-labelledby="recruitment-events-heading">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 id="recruitment-events-heading" className="text-lg font-bold text-slate-950 dark:text-white">Recruitment calendar</h3>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">Schedule one interview or examination for selected applications. Each candidate receives a private in-app invitation and a versioned, QR-verifiable PDF.</p>
        </div>
        <button type="button" onClick={() => { resetForm(); setSuccess(null); }} className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-slate-900 px-3 text-sm font-semibold text-white dark:bg-slate-100 dark:text-slate-900"><Plus className="h-4 w-4" aria-hidden="true" />Schedule event</button>
      </header>

      <div className="grid gap-3 sm:grid-cols-3">
        {[
          ['Scheduled events', analytics ? activeEventCount : '—'],
          ['Applicant invitations', analytics ? invitedCount : '—'],
          ['Pending interview responses', analytics ? pendingCount : '—'],
        ].map(([label, value]) => <article key={label} className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">{label}</p>
          <p className="mt-2 text-2xl font-bold text-slate-950 dark:text-white">{typeof value === 'number' ? value.toLocaleString() : value}</p>
          {label === 'Applicant invitations' && <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{analytics ? `${acceptedCount} accepted · ${analytics.declinedInvitations} declined` : 'Response data unavailable'}</p>}
        </article>)}
      </div>

      {error && <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800 dark:border-rose-900 dark:bg-rose-950/30 dark:text-rose-200">{error}<button type="button" onClick={() => void refreshEvents()} className="ml-2 font-semibold underline">Retry</button></p>}
      {success && <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-200">{success}</p>}

      {(editingEvent || reviewOpen) && <div className="rounded-2xl border border-cyan-200 bg-white p-4 dark:border-cyan-900 dark:bg-slate-900 sm:p-5">
        <h4 className="font-bold text-slate-950 dark:text-white">{editingEvent ? `Reschedule ${editingEvent.title}` : 'Schedule an event'}</h4>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {!editingEvent && <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">Event type
            <select value={form.eventType} onChange={(event) => updateForm('eventType', event.target.value)} className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white">
              <option value="INTERVIEW">Interview</option><option value="EXAMINATION">Examination</option>
            </select>
          </label>}
          <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">Event title
            <input value={form.title} maxLength={191} onChange={(event) => updateForm('title', event.target.value)} className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white" placeholder={form.eventType === 'INTERVIEW' ? 'Final interview' : 'Written examination'} />
          </label>
          <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">Starts
            <input type="datetime-local" min={localInputValue(new Date())} value={form.startsAt} onChange={(event) => updateForm('startsAt', event.target.value)} className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white" />
          </label>
          <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">Ends (optional)
            <input type="datetime-local" min={form.startsAt} value={form.endsAt} onChange={(event) => updateForm('endsAt', event.target.value)} className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white" />
          </label>
          <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">Location or meeting link
            <input value={form.location} maxLength={500} onChange={(event) => updateForm('location', event.target.value)} className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white" placeholder="Office address or approved meeting link" />
          </label>
          <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">Time zone
            <input value={form.timeZone} readOnly className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 bg-slate-50 px-3 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white" />
          </label>
          <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 sm:col-span-2">Candidate instructions
            <textarea value={form.instructions} maxLength={5000} rows={3} onChange={(event) => updateForm('instructions', event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white" placeholder="Preparation, required documents, or arrival details" />
          </label>
        </div>

        {!editingEvent && <fieldset className="mt-4 rounded-xl border border-slate-200 p-3 dark:border-slate-700">
          <legend className="px-1 text-xs font-semibold text-slate-700 dark:text-slate-300">Applicants ({selectedIds.length} selected)</legend>
          <div className="max-h-52 space-y-1 overflow-y-auto">
            {selectableApplications.map((application) => <label key={application.id} className="flex min-h-10 items-center gap-3 rounded-lg px-2 text-sm hover:bg-slate-50 dark:hover:bg-slate-800">
              <input type="checkbox" checked={selectedIds.includes(application.id)} onChange={(event) => {
                setSelectedIds((ids) => event.target.checked ? [...ids, application.id] : ids.filter((id) => id !== application.id));
                setRequestId(null);
              }} className="h-4 w-4 rounded border-slate-300 text-cyan-800 focus:ring-cyan-700" />
              <span className="min-w-0 flex-1 truncate font-medium text-slate-800 dark:text-slate-200">{application.candidateName} · {application.jobTitle}</span>
              <span className="shrink-0 text-xs text-slate-500 dark:text-slate-400">{application.status.replaceAll('_', ' ').toLowerCase()}</span>
            </label>)}
            {selectableApplications.length === 0 && <p className="py-3 text-sm text-slate-500">No active applications are available for this event.</p>}
          </div>
        </fieldset>}
        {editingEvent && <p className="mt-3 text-xs leading-5 text-amber-800 dark:text-amber-200">Rescheduling issues a new invitation version for each original applicant and sends an updated in-app notice. Older versions remain archived but are marked superseded.</p>}
        <div className="mt-4 flex flex-wrap justify-end gap-2">
          <button type="button" onClick={resetForm} className="min-h-10 rounded-lg border border-slate-300 px-3 text-sm font-semibold text-slate-700 dark:border-slate-700 dark:text-slate-200">Close</button>
          <button type="button" disabled={saving || !form.title.trim() || !form.startsAt || (!editingEvent && selectedIds.length === 0)} onClick={() => editingEvent ? void submitEvent() : setReviewOpen(true)} className="min-h-10 rounded-lg bg-cyan-800 px-3 text-sm font-semibold text-white disabled:opacity-50">{saving ? 'Saving…' : editingEvent ? 'Confirm reschedule' : 'Review recipients'}</button>
        </div>
      </div>}

      {reviewOpen && <div className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/60 p-4">
        <section role="dialog" aria-modal="true" aria-labelledby="event-review-title" className="max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-700 dark:bg-slate-950">
          <h3 id="event-review-title" className="text-lg font-bold text-slate-950 dark:text-white">Confirm event and notifications</h3>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">{form.eventType === 'INTERVIEW' ? 'Interview' : 'Examination'} · {form.title} · {form.startsAt ? eventDateLabel(new Date(form.startsAt).toISOString(), form.timeZone) : ''}</p>
          <p className="mt-2 text-sm font-semibold text-slate-800 dark:text-slate-100">{selectedApplications.length} applicant{selectedApplications.length === 1 ? '' : 's'} will be notified privately and receive a personalised PDF invitation.</p>
          <ul className="mt-3 max-h-40 list-inside list-disc space-y-1 overflow-y-auto text-sm text-slate-700 dark:text-slate-300">{selectedApplications.map((application) => <li key={application.id}>{application.candidateName} · {application.jobTitle}</li>)}</ul>
          <div className="mt-4 flex justify-end gap-2">
            <button type="button" disabled={saving} onClick={() => setReviewOpen(false)} className="min-h-10 rounded-lg border border-slate-300 px-4 text-sm font-semibold dark:border-slate-700 dark:text-slate-200">Back</button>
            <button type="button" disabled={saving} onClick={() => void submitEvent()} className="min-h-10 rounded-lg bg-slate-900 px-4 text-sm font-semibold text-white disabled:opacity-50 dark:bg-slate-100 dark:text-slate-900">{saving ? 'Scheduling…' : 'Confirm and notify'}</button>
          </div>
        </section>
      </div>}

      <div className="space-y-3">
        {loading && <p role="status" className="rounded-xl border border-slate-200 p-5 text-center text-sm text-slate-500 dark:border-slate-700">Loading event calendar…</p>}
        {!loading && events.length === 0 && <div className="rounded-xl border border-dashed border-slate-300 p-7 text-center dark:border-slate-700"><Calendar className="mx-auto h-7 w-7 text-slate-400" aria-hidden="true" /><p className="mt-2 font-semibold text-slate-800 dark:text-slate-200">No recruitment events</p><p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Create an interview or examination event from selected applications.</p></div>}
        {events.map((event) => <article key={event.id} className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2"><h4 className="font-bold text-slate-950 dark:text-white">{event.title}</h4><span className={`rounded-full px-2 py-1 text-[10px] font-bold ${event.status === 'SCHEDULED' ? 'bg-cyan-50 text-cyan-900 dark:bg-cyan-950 dark:text-cyan-200' : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'}`}>{event.status.toLowerCase()}</span></div>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{event.eventType === 'INTERVIEW' ? 'Interview' : 'Examination'} · {eventDateLabel(event.startsAt, event.timeZone)} · {event.timeZone}</p>
              {event.location && <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{event.location}</p>}
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{event.participantCount} applicant{event.participantCount === 1 ? '' : 's'} · {event.acceptedCount} accepted · {event.declinedCount} declined</p>
            </div>
            {event.status === 'SCHEDULED' && <div className="flex gap-2">
              <button type="button" disabled={saving} onClick={() => startEditing(event)} className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-slate-300 px-2.5 text-xs font-semibold dark:border-slate-700 dark:text-slate-200">Reschedule</button>
              <button type="button" disabled={saving} onClick={() => void cancelEvent(event)} className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-rose-200 px-2.5 text-xs font-semibold text-rose-800 dark:border-rose-900 dark:text-rose-200"><X className="h-3.5 w-3.5" aria-hidden="true" />Cancel</button>
            </div>}
          </div>
          {event.participants.length > 0 && <div className="mt-4 divide-y divide-slate-100 border-t border-slate-100 dark:divide-slate-800 dark:border-slate-800">
            {event.participants.map((participant) => <div key={participant.applicationId} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
              <span className="min-w-0"><span className="block truncate text-sm font-semibold text-slate-800 dark:text-slate-200">{participant.candidateName}</span><span className="block truncate text-xs text-slate-500 dark:text-slate-400">{participant.jobTitle} · {participant.responseStatus.toLowerCase()}</span></span>
              {participant.documents.map((document) => <a key={document.reference} href={`/api/recruitment-events/documents/${encodeURIComponent(document.reference)}/download`} className="inline-flex min-h-8 shrink-0 items-center gap-1 rounded-lg border border-cyan-300 px-2 text-xs font-semibold text-cyan-900 dark:border-cyan-800 dark:text-cyan-200"><Download className="h-3.5 w-3.5" aria-hidden="true" />Invitation v{document.version} · {document.status.toLowerCase()}</a>)}
            </div>)}
          </div>}
        </article>)}
      </div>
    </section>
  );
};
