import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeJobSearchFilters } from './job-search.filters';

test('returns undefined when no search filters are supplied', () => {
  assert.equal(normalizeJobSearchFilters(), undefined);
  assert.equal(normalizeJobSearchFilters({ q: '  ', city: 'All', skill: '  ' }), undefined);
});

test('trims text filters and removes the All-city sentinel', () => {
  assert.deepEqual(
    normalizeJobSearchFilters({ q: '  frontend engineer  ', city: 'All', skill: ' React ' }),
    { q: 'frontend engineer', city: undefined, type: undefined, skill: 'React', minSalary: undefined },
  );
});

test('preserves valid structured filters and rejects non-finite salary values', () => {
  assert.deepEqual(
    normalizeJobSearchFilters({ city: '  Addis Ababa ', type: ' FULL_TIME ', minSalary: Number.NaN }),
    { q: undefined, city: 'Addis Ababa', type: 'FULL_TIME', skill: undefined, minSalary: undefined },
  );
  assert.equal(normalizeJobSearchFilters({ minSalary: 12000 })?.minSalary, 12000);
  assert.equal(normalizeJobSearchFilters({ minSalary: 0 })?.minSalary, 0);
});
