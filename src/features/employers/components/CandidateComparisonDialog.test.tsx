import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import test from 'node:test';
import type { Application } from '@/shared/types';
import { CandidateComparisonDialog } from './CandidateComparisonDialog';

const candidate = (id: string, name: string, overrides: Partial<Application> = {}): Application => ({
  id,
  jobId: 'job-1',
  jobTitle: 'Software Engineer',
  employerName: 'Example Employer',
  jobSeekerId: `profile-${id}`,
  candidateName: name,
  candidateHeadline: 'Frontend Developer',
  candidateEmail: 'private@example.test',
  candidatePhone: '+251900000000',
  candidateCity: 'Addis Ababa',
  candidateEducation: 'BSc Computer Science',
  candidateExperienceYears: 3,
  candidateSkills: 'React, TypeScript',
  candidateProfileVisibility: 'REGISTERED',
  status: 'SHORTLISTED',
  matchScore: 82,
  coverNote: 'A private cover note',
  appliedAt: '2026-12-01T10:00:00.000Z',
  ...overrides,
});

test('candidate comparison displays shared recruitment criteria and excludes contact details', () => {
  const markup = renderToStaticMarkup(
    <CandidateComparisonDialog
      applications={[candidate('a1', 'Candidate One'), candidate('a2', 'Candidate Two', { matchScore: 74 })]}
      onClose={() => undefined}
    />,
  );
  assert.match(markup, /Candidate comparison/);
  assert.match(markup, /Candidate One/);
  assert.match(markup, /Candidate Two/);
  assert.match(markup, /Skills match/);
  assert.match(markup, /82%/);
  assert.match(markup, /74%/);
  assert.match(markup, /Contact information and cover-note content are intentionally excluded/);
  assert.doesNotMatch(markup, /private@example\.test/);
  assert.doesNotMatch(markup, /\+251900000000/);
  assert.doesNotMatch(markup, /A private cover note/);
});

test('candidate comparison labels privacy-restricted profile fields as not shared', () => {
  const markup = renderToStaticMarkup(
    <CandidateComparisonDialog
      applications={[
        candidate('a1', 'Private Candidate', {
          candidateProfileVisibility: 'PRIVATE',
          candidateHeadline: 'Hidden headline',
          candidateCity: 'Hidden city',
          candidateEducation: 'Hidden degree',
          candidateExperienceYears: 9,
          candidateSkills: 'Hidden skills',
        }),
        candidate('a2', 'Shared Candidate'),
      ]}
      onClose={() => undefined}
    />,
  );
  assert.match(markup, /Private Candidate/);
  assert.match(markup, /Profile visibility/);
  assert.match(markup, /Not shared/);
  assert.match(markup, /Private/);
});

test('private profiles never expose profile attributes even if API payload contains them', () => {
  const markup = renderToStaticMarkup(
    <CandidateComparisonDialog
      applications={[
        candidate('a1', 'Private Candidate', {
          candidateProfileVisibility: 'PRIVATE',
          candidateHeadline: 'Hidden headline',
          candidateCity: 'Hidden city',
          candidateEducation: 'Hidden degree',
          candidateExperienceYears: 99,
          candidateSkills: 'Hidden skills',
        }),
        candidate('a2', 'Shared Candidate'),
      ]}
      onClose={() => undefined}
    />,
  );
  assert.doesNotMatch(markup, /Hidden headline/);
  assert.doesNotMatch(markup, /Hidden city/);
  assert.doesNotMatch(markup, /Hidden degree/);
  assert.doesNotMatch(markup, /99 years/);
  assert.doesNotMatch(markup, /Hidden skills/);
  assert.match(markup, /Not shared/);
});
