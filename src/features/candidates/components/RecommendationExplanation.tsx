import React from 'react';

export interface RecommendationScoreBreakdown {
  skillScore: number;
  skillWeight: number;
  experienceScore: number;
  experienceWeight: number;
  formula: string;
}

export interface RecommendationExperienceAlignment {
  candidateYears: number;
  requiredYears: number;
  score: number;
  status: 'EXCEEDS' | 'MEETS' | 'DEVELOPING';
  detail: string;
}

interface RecommendationExplanationProps {
  scoringBreakdown?: RecommendationScoreBreakdown | null;
  experienceAlignment?: RecommendationExperienceAlignment | null;
  strengths?: string[];
  actionableInsights?: string[];
  disclaimer?: string | null;
}

const boundedPercent = (value: number) => Math.max(0, Math.min(100, Number.isFinite(value) ? value : 0));

export const RecommendationExplanation: React.FC<RecommendationExplanationProps> = ({
  scoringBreakdown,
  experienceAlignment,
  strengths = [],
  actionableInsights = [],
  disclaimer,
}) => {
  if (!scoringBreakdown && !experienceAlignment && strengths.length === 0 && actionableInsights.length === 0 && !disclaimer) {
    return (
      <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-900 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-100">
        A detailed match explanation is not available for this vacancy yet. Review the stated job requirements before applying.
      </p>
    );
  }

  return (
    <section className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/60" aria-label="Why this job matches your profile">
      <div>
        <h4 className="text-sm font-bold text-slate-900 dark:text-white">Why this job matches your profile</h4>
        <p className="mt-1 text-xs leading-5 text-slate-600 dark:text-slate-400">The compatibility score measures profile alignment. It is not a probability of being hired.</p>
      </div>
      {scoringBreakdown && (
        <div className="grid gap-3 sm:grid-cols-2">
          {scoringBreakdown.skillWeight > 0 && (
            <article className="rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">Skill alignment</span>
                <strong className="text-sm tabular-nums text-slate-900 dark:text-white">{boundedPercent(scoringBreakdown.skillScore)}%</strong>
              </div>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                <div className="h-full rounded-full bg-emerald-600" style={{ width: `${boundedPercent(scoringBreakdown.skillScore)}%` }} />
              </div>
              <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">Weight in total score: {Math.round(scoringBreakdown.skillWeight * 100)}%</p>
            </article>
          )}
          {scoringBreakdown.experienceWeight > 0 && (
            <article className="rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">Experience alignment</span>
                <strong className="text-sm tabular-nums text-slate-900 dark:text-white">{boundedPercent(scoringBreakdown.experienceScore)}%</strong>
              </div>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                <div className="h-full rounded-full bg-cyan-700" style={{ width: `${boundedPercent(scoringBreakdown.experienceScore)}%` }} />
              </div>
              <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">Weight in total score: {Math.round(scoringBreakdown.experienceWeight * 100)}%</p>
            </article>
          )}
        </div>
      )}
      {experienceAlignment && (
        <p className="text-xs leading-5 text-slate-700 dark:text-slate-300">
          {experienceAlignment.detail} <span className="font-semibold">Your profile: {experienceAlignment.candidateYears} years; role requirement: {experienceAlignment.requiredYears} years.</span>
        </p>
      )}
      {strengths.length > 0 && (
        <div>
          <h5 className="text-xs font-bold text-slate-800 dark:text-slate-200">Profile strengths</h5>
          <ul className="mt-1 list-inside list-disc space-y-1 text-xs leading-5 text-slate-600 dark:text-slate-400">
            {strengths.slice(0, 5).map((strength) => <li key={strength}>{strength}</li>)}
          </ul>
        </div>
      )}
      {actionableInsights.length > 0 && (
        <div>
          <h5 className="text-xs font-bold text-slate-800 dark:text-slate-200">Recommended next steps</h5>
          <ul className="mt-1 list-inside list-disc space-y-1 text-xs leading-5 text-slate-600 dark:text-slate-400">
            {actionableInsights.slice(0, 5).map((insight) => <li key={insight}>{insight}</li>)}
          </ul>
        </div>
      )}
      {scoringBreakdown?.formula && <p className="rounded-md bg-white px-3 py-2 font-mono text-[10px] leading-5 text-slate-600 dark:bg-slate-900 dark:text-slate-400">{scoringBreakdown.formula}</p>}
      {disclaimer && <p className="border-t border-slate-200 pt-2 text-[10px] leading-5 text-slate-500 dark:border-slate-800 dark:text-slate-400">{disclaimer}</p>}
    </section>
  );
};
