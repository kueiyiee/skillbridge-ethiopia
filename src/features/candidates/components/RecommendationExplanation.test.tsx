import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import test from 'node:test';
import { RecommendationExplanation } from './RecommendationExplanation';

test('recommendation explanation displays weighted score, evidence, next steps and disclaimer', () => {
  const markup = renderToStaticMarkup(
    <RecommendationExplanation
      scoringBreakdown={{ skillScore: 80, skillWeight: 0.7, experienceScore: 60, experienceWeight: 0.3, formula: 'Score = (80 × 0.70) + (60 × 0.30) = 74%' }}
      experienceAlignment={{ candidateYears: 2, requiredYears: 3, score: 60, status: 'DEVELOPING', detail: 'Candidate has 2 years of experience (target: 3 yrs).' }}
      strengths={['Proficient in TypeScript (ADVANCED)']}
      actionableInsights={['Deepen Docker from BEGINNER to INTERMEDIATE.']}
      disclaimer="This score is not a hiring probability."
    />,
  );
  assert.match(markup, /Why this job matches your profile/);
  assert.match(markup, /Skill alignment/);
  assert.match(markup, /Experience alignment/);
  assert.match(markup, /Weight in total score: 70%/);
  assert.match(markup, /Proficient in TypeScript/);
  assert.match(markup, /Deepen Docker/);
  assert.match(markup, /not a hiring probability/);
});

test('recommendation explanation does not invent missing scoring details', () => {
  const markup = renderToStaticMarkup(<RecommendationExplanation />);
  assert.match(markup, /detailed match explanation is not available/);
  assert.doesNotMatch(markup, /Score =/);
});

test('recommendation explanation hides skill alignment when a role has no catalog skill criteria', () => {
  const markup = renderToStaticMarkup(
    <RecommendationExplanation
      scoringBreakdown={{ skillScore: 0, skillWeight: 0, experienceScore: 100, experienceWeight: 1, formula: 'Score = experience only' }}
    />,
  );
  assert.doesNotMatch(markup, /Skill alignment/);
  assert.match(markup, /Experience alignment/);
});
