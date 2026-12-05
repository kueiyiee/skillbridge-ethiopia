import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import test from 'node:test';
import { CandidateApplicationTimeline } from './CandidateApplicationTimeline';

test('application timeline shows the actual submission timestamp and current stage', () => {
  const markup = renderToStaticMarkup(
    <CandidateApplicationTimeline
      applicationId="application-1"
      appliedAt="2026-12-01T09:30:00.000Z"
      currentStatus="INTERVIEW_SCHEDULED"
    />,
  );
  assert.match(markup, /Application progress timeline/);
  assert.match(markup, /Application submitted/);
  assert.match(markup, /2026-12-01T09:30:00\.000Z/);
  assert.match(markup, /interview scheduled/);
  assert.match(markup, /does not infer missing status-change dates/);
});
