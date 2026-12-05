import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import test from 'node:test';
import type { EmployerVerificationDocument } from '@/src/services/api-client';
import { VerificationDocumentReviewCard } from './VerificationDocumentReviewCard';

const documentFixture: EmployerVerificationDocument = {
  id: 'doc-1',
  employerId: 'employer-1',
  verificationRecordId: 'verification-1',
  category: 'BUSINESS_REGISTRATION',
  originalFilename: 'business-registration.pdf',
  contentType: 'application/pdf',
  sizeBytes: 2048,
  status: 'PENDING',
  reviewNotes: null,
  submittedAt: '2026-12-05T10:00:00.000Z',
  reviewedAt: null,
  reviewerName: null,
};

test('pending verification document exposes labelled decision and required review note controls', () => {
  const markup = renderToStaticMarkup(
    <VerificationDocumentReviewCard
      document={documentFixture}
      busy={false}
      onReview={async () => undefined}
      onPreview={() => undefined}
      onDownload={() => undefined}
    />,
  );
  assert.match(markup, /business-registration\.pdf/);
  assert.match(markup, /Document decision/);
  assert.match(markup, /Review note/);
  assert.match(markup, /Record review/);
  assert.match(markup, /required=""/);
});

test('finalised verification document cannot be reviewed again from the card', () => {
  const markup = renderToStaticMarkup(
    <VerificationDocumentReviewCard
      document={{ ...documentFixture, status: 'APPROVED', reviewerName: 'Platform Admin', reviewedAt: '2026-12-05T11:00:00.000Z' }}
      busy={false}
      onReview={async () => undefined}
      onPreview={() => undefined}
      onDownload={() => undefined}
    />,
  );
  assert.match(markup, /Reviewed by Platform Admin/);
  assert.doesNotMatch(markup, /Record review/);
  assert.doesNotMatch(markup, /Document decision/);
});
