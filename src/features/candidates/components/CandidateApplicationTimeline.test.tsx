import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import test from 'node:test';
import { CandidateApplicationTimelineView } from './CandidateApplicationTimeline';

test('application timeline shows persisted submission and application events with their real timestamps', () => {
  const markup = renderToStaticMarkup(
    <CandidateApplicationTimelineView
      appliedAt="2026-12-01T09:30:00.000Z"
      currentStatus="INTERVIEW_SCHEDULED"
      events={[
        {
          id: 'event-1',
          label: 'Interview invitation',
          detail: 'Interview for the Software Engineer role',
          date: '2026-12-03T10:00:00.000Z',
          dueAt: '2026-12-08T08:00:00.000Z',
          actionStatus: 'ACCEPTED',
          kind: 'INTERVIEW_INVITATION',
        },
      ]}
    />,
  );
  assert.match(markup, /Application submitted/);
  assert.match(markup, /2026-12-01T09:30:00\.000Z/);
  assert.match(markup, /Interview invitation/);
  assert.match(markup, /2026-12-03T10:00:00\.000Z/);
  assert.match(markup, /Scheduled for/);
  assert.match(markup, /Invitation accepted/);
  assert.match(markup, /interview scheduled/);
  assert.match(markup, /does not infer missing status-change dates/);
});

test('application timeline has an honest empty state when no application events are recorded', () => {
  const markup = renderToStaticMarkup(
    <CandidateApplicationTimelineView
      appliedAt="2026-12-01T09:30:00.000Z"
      currentStatus="APPLIED"
      events={[]}
    />,
  );
  assert.match(markup, /No additional status changes or interview events/);
});
