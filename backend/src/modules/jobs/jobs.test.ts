import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { getLocationMatchValues, getLocationOptions } from '@/shared/ethiopiaLocations';
import { jobCreationSchema, jobSearchSchema } from './jobs.schemas';
import { mapJob } from './jobs.mapper';
import { assertApplicationIsNew, assertEmployerCanPublishJob, assertEmployerIsVerified, assertJobCanBePublished, assertJobOwnedByEmployer } from './jobs.policy';
import { db } from '../../infrastructure/database/drizzle';
import { listJobs } from './jobs.service';
import { calculateJobMatch } from '../../services/job-matching.service';

const validJob = {
  title: 'Backend Engineer',
  summary: 'Build services for the hiring platform.',
  responsibilities: ['Design APIs'],
  qualifications: ['TypeScript'],
  skillRequirements: [{ skillId: 'skill-postgresql' }],
};

describe('jobs schemas', () => {
  it('applies safe defaults to valid job creation input', () => {
    const result = jobCreationSchema.safeParse(validJob);
    assert.equal(result.success, true);
    if (result.success) {
      assert.equal(result.data.jobType, 'FULL_TIME');
      assert.equal(result.data.city, 'Addis Ababa');
      assert.equal(result.data.skillRequirements[0].requiredLevel, 'INTERMEDIATE');
    }
  });

  it('allows job creation without structured skill requirements', () => {
    const result = jobCreationSchema.safeParse({
      ...validJob,
      skillRequirements: [],
    });
    assert.equal(result.success, true);
    if (result.success) assert.deepEqual(result.data.skillRequirements, []);

    const omittedRequirements = jobCreationSchema.safeParse({
      title: 'Registered Nurse',
      summary: 'Provide patient care in a clinical setting.',
      responsibilities: ['Assess patient needs'],
      qualifications: ['Valid nursing license'],
    });
    assert.equal(omittedRequirements.success, true);
    if (omittedRequirements.success) assert.deepEqual(omittedRequirements.data.skillRequirements, []);
  });

  it('rejects invalid minimum salary and non-catalog skill requirements', () => {
    const result = jobCreationSchema.safeParse({
      ...validJob,
      salaryMinETB: -1,
    });
    assert.equal(result.success, false);
    assert.equal(jobCreationSchema.safeParse({
      ...validJob,
      skillRequirements: [{ skillName: 'Not a catalog skill' }],
    }).success, false);
  });

  it('rejects salary ranges where the maximum is below the minimum', () => {
    assert.equal(jobCreationSchema.safeParse({
      ...validJob,
      salaryMinETB: 50000,
      salaryMaxETB: 40000,
    }).success, false);
  });

  it('coerces the salary query parameter to a bounded integer', () => {
    const result = jobSearchSchema.safeParse({ minSalary: '12000' });
    assert.equal(result.success, true);
    if (result.success) assert.equal(result.data.minSalary, 12000);
    assert.equal(jobSearchSchema.safeParse({ minSalary: '-1' }).success, false);
  });

  it('accepts bounded server-side pagination and employment filters', () => {
    const result = jobSearchSchema.safeParse({ page: '3', pageSize: '25', jobType: 'FULL_TIME' });
    assert.equal(result.success, true);
    if (result.success) {
      assert.equal(result.data.page, 3);
      assert.equal(result.data.pageSize, 25);
      assert.equal(result.data.jobType, 'FULL_TIME');
    }
    assert.equal(jobSearchSchema.safeParse({ page: '0' }).success, false);
    assert.equal(jobSearchSchema.safeParse({ pageSize: '51' }).success, false);
  });

  it('includes all current Ethiopian regions and city aliases for filtering', () => {
    const allRegions = getLocationOptions('');
    assert.equal(allRegions.some((location: { name: string }) => location.name === 'Addis Ababa City Administration'), true);
    assert.equal(allRegions.some((location: { name: string }) => location.name === 'Sidama Region'), true);
    assert.equal(allRegions.some((location: { name: string }) => location.name === 'Tigray Region'), true);
    assert.equal(allRegions.some((location: { name: string }) => location.name === 'Hawassa'), true);
    assert.equal(allRegions.some((location: { name: string }) => location.name === 'Dire Dawa City Administration'), true);
    assert.ok(getLocationMatchValues('Sidama Region').includes('hawassa'));
    assert.ok(getLocationMatchValues('SNNPR').includes('sidama region'));
  });
});

describe('jobs mapping and policy', () => {
  it('normalizes stored JSON lists and applicant counts', () => {
    const job = mapJob({
      responsibilities: '["Design APIs"]',
      qualifications: 'invalid json',
      applicantsCount: '4',
    }, [{ skillName: 'PostgreSQL' }]);

    assert.deepEqual(job.responsibilities, ['Design APIs']);
    assert.deepEqual(job.qualifications, ['invalid json']);
    assert.equal(job.applicantsCount, 4);
    assert.equal(job.skillRequirements.length, 1);
  });

  it('rejects actions on jobs owned by another employer', () => {
    assert.throws(() => assertJobOwnedByEmployer(false), { statusCode: 403 });
    assert.doesNotThrow(() => assertJobOwnedByEmployer(true));
  });

  it('requires organization verification before publishing a vacancy', () => {
    assert.throws(() => assertEmployerCanPublishJob(false), { statusCode: 403 });
    assert.doesNotThrow(() => assertEmployerCanPublishJob(true));
  });

  it('requires organization verification for all recruiting actions', () => {
    assert.throws(() => assertEmployerIsVerified(false), { statusCode: 403 });
    assert.doesNotThrow(() => assertEmployerIsVerified(true));
  });

  it('does not allow expired vacancies to be republished', () => {
    assert.throws(() => assertJobCanBePublished(true), { statusCode: 409 });
    assert.doesNotThrow(() => assertJobCanBePublished(false));
  });

  it('rejects duplicate applications', () => {
    assert.throws(() => assertApplicationIsNew(true), { statusCode: 409 });
    assert.doesNotThrow(() => assertApplicationIsNew(false));
  });
});

it('does not present missing catalog skills as a perfect skills match', async () => {
  const originalQuery = db.query;
  db.query = async <T = unknown>(statement: string) => {
    if (statement.includes('FROM jobs j')) {
      return { rows: [{ title: 'Registered Nurse', minExperienceYears: 2 }] as T[], rowCount: 1 };
    }
    if (statement.includes('FROM job_skill_requirements jsr')) {
      return { rows: [] as T[], rowCount: 0 };
    }
    if (statement.includes('SELECT "experienceYears", headline')) {
      return { rows: [{ experienceYears: 2 }] as T[], rowCount: 1 };
    }
    if (statement.includes('FROM job_seeker_skills jsk')) {
      return { rows: [] as T[], rowCount: 0 };
    }
    throw new Error('Unexpected query in job-match test.');
  };

  try {
    const result = await calculateJobMatch('job-1', 'candidate-1');
    assert.equal(result.overallMatchScore, 100);
    assert.equal(result.scoringBreakdown.skillScore, 0);
    assert.equal(result.scoringBreakdown.skillWeight, 0);
    assert.equal(result.scoringBreakdown.experienceWeight, 1);
    assert.match(result.recommendationReason, /No catalog skill criteria/);
    assert.match(result.actionableInsights[0], /not evaluated by the catalog-based match score/);
    assert.doesNotMatch(result.strengths.join(' '), /computing/i);
  } finally {
    db.query = originalQuery;
  }
});

it('loads one bounded job page and its skill requirements in a batched query', async () => {
  const originalQuery = db.query;
  const statements: string[] = [];
  db.query = async <T = unknown>(statement: string, params: unknown[] = []) => {
    statements.push(statement);
    if (statement.includes('SELECT COUNT(*) AS total')) {
      return { rows: [{ total: '23' }] as T[], rowCount: 1 };
    }
    if (statement.includes('FROM jobs j')) {
      assert.deepEqual(params, [10, 10]);
      return {
        rows: [
          { id: 'job-1', title: 'Engineer', responsibilities: '[]', qualifications: '[]', applicantsCount: 0 },
          { id: 'job-2', title: 'Analyst', responsibilities: '[]', qualifications: '[]', applicantsCount: 0 },
        ] as T[],
        rowCount: 2,
      };
    }
    if (statement.includes('FROM job_skill_requirements jsr')) {
      assert.deepEqual(params, ['job-1', 'job-2']);
      return {
        rows: [
          { id: 'req-1', jobId: 'job-1', skillName: 'TypeScript' },
          { id: 'req-2', jobId: 'job-2', skillName: 'SQL' },
        ] as T[],
        rowCount: 2,
      };
    }
    throw new Error('Unexpected query in job-list test.');
  };

  try {
    const result = await listJobs({ page: 2, pageSize: 10 });
    assert.equal(result.count, 23);
    assert.equal(result.page, 2);
    assert.equal(result.pageSize, 10);
    assert.equal(result.totalPages, 3);
    assert.equal(result.data.length, 2);
    assert.deepEqual(result.data.map((job) => job.skillRequirements.map((requirement) => requirement.skillName)), [
      ['TypeScript'],
      ['SQL'],
    ]);
    assert.equal(statements.length, 3);
    assert.match(statements[1], /ORDER BY j\."createdAt" DESC, j\.id ASC\s+LIMIT \$1 OFFSET \$2/);
    assert.match(statements[2], /"jobId" IN \(\$1, \$2\)/);
  } finally {
    db.query = originalQuery;
  }
});

it('applies public filters before counting and limiting job results', async () => {
  const originalQuery = db.query;
  db.query = async <T = unknown>(statement: string, params: unknown[] = []) => {
    if (statement.includes('SELECT COUNT(*) AS total')) {
      assert.deepEqual(params, ['Remote', 'FULL_TIME', 'typescript', 15000]);
      assert.match(statement, /j\."jobType" = \$2/);
      assert.match(statement, /LOWER\(s\.name\) = \$3/);
      assert.match(statement, /j\."salaryMinETB" >= \$4/);
      return { rows: [{ total: '2' }] as T[], rowCount: 1 };
    }
    if (statement.includes('SELECT j.*')) {
      assert.deepEqual(params, ['Remote', 'FULL_TIME', 'typescript', 15000, 1, 0]);
      assert.match(statement, /LIMIT \$5 OFFSET \$6/);
      return {
        rows: [{ id: 'job-1', title: 'Engineer', responsibilities: '[]', qualifications: '[]', applicantsCount: 0 }] as T[],
        rowCount: 1,
      };
    }
    if (statement.includes('FROM job_skill_requirements jsr')) {
      return { rows: [], rowCount: 0 };
    }
    throw new Error('Unexpected query in public filter test.');
  };

  try {
    const result = await listJobs({
      type: 'Remote',
      jobType: 'FULL_TIME',
      skill: 'TypeScript',
      minSalary: 15000,
      page: 1,
      pageSize: 1,
    });
    assert.equal(result.count, 2);
    assert.equal(result.totalPages, 2);
    assert.equal(result.data.length, 1);
  } finally {
    db.query = originalQuery;
  }
});
