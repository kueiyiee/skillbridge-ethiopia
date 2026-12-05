import { useState } from 'react';
import type { EmployerVerificationDocument } from '@/src/services/api-client';

export function VerificationDocumentReviewCard({
  document,
  busy,
  onReview,
  onPreview,
  onDownload,
}: {
  document: EmployerVerificationDocument;
  busy: boolean;
  onReview: (document: EmployerVerificationDocument, status: EmployerVerificationDocument['status'], notes: string) => Promise<void>;
  onPreview: (document: EmployerVerificationDocument) => void;
  onDownload: (document: EmployerVerificationDocument) => void;
}) {
  const [status, setStatus] = useState<EmployerVerificationDocument['status']>('APPROVED');
  const [notes, setNotes] = useState('');
  const finalized = document.status === 'APPROVED' || document.status === 'REJECTED';
  return (
    <article className="rounded-lg border border-slate-200 p-3 dark:border-slate-700">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="break-all text-sm font-semibold text-slate-900 dark:text-white">{document.originalFilename}</p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{document.category.replaceAll('_', ' ')} · {(document.sizeBytes / 1024).toFixed(0)} KB · Submitted {new Date(document.submittedAt).toLocaleString()}</p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Status: {document.status.replaceAll('_', ' ')}{document.reviewerName ? ` · Reviewed by ${document.reviewerName}` : ''}{document.reviewedAt ? ` · ${new Date(document.reviewedAt).toLocaleString()}` : ''}</p>
          {document.reviewNotes && <p className="mt-2 text-xs text-amber-800 dark:text-amber-200">Reviewer feedback: {document.reviewNotes}</p>}
        </div>
        <div className="flex gap-2">
          <button type="button" disabled={busy} onClick={() => onPreview(document)} className="min-h-8 rounded-md border border-slate-300 px-2.5 text-xs font-semibold disabled:opacity-50 dark:border-slate-700">Preview</button>
          <button type="button" disabled={busy} onClick={() => onDownload(document)} className="min-h-8 rounded-md border border-slate-300 px-2.5 text-xs font-semibold disabled:opacity-50 dark:border-slate-700">Download</button>
        </div>
      </div>
      {!finalized && <form onSubmit={(event) => { event.preventDefault(); void onReview(document, status, notes); }} className="mt-3 grid gap-2 sm:grid-cols-[180px_1fr_auto] sm:items-end">
        <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">Document decision
          <select value={status} onChange={(event) => setStatus(event.target.value as EmployerVerificationDocument['status'])} className="mt-1 min-h-9 w-full rounded-md border border-slate-300 bg-white px-2 text-xs dark:border-slate-700 dark:bg-slate-950">
            <option value="APPROVED">Approve document</option>
            <option value="REJECTED">Reject document</option>
            <option value="RESUBMISSION_REQUIRED">Request replacement</option>
          </select>
        </label>
        <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">Review note
          <input required minLength={3} maxLength={1000} value={notes} onChange={(event) => setNotes(event.target.value)} className="mt-1 min-h-9 w-full rounded-md border border-slate-300 bg-white px-2 text-xs dark:border-slate-700 dark:bg-slate-950" />
        </label>
        <button type="submit" disabled={busy || notes.trim().length < 3} className="min-h-9 rounded-md bg-[#10243c] px-3 text-xs font-semibold text-white disabled:opacity-50 dark:bg-cyan-800">{busy ? 'Saving…' : 'Record review'}</button>
      </form>}
    </article>
  );
}
