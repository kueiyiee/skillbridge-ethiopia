import assert from 'node:assert/strict';
import test from 'node:test';
import { adminReportDefinitions, getReportDateRange } from './admin-report-definitions';

test('admin report definitions expose a non-empty field schema for every supported report', () => {
  const supportedTypes = [
    'platform-overview',
    'employer-verification',
    'user-management',
    'jobs-moderation',
    'applications',
    'audit-activity',
    'system-health',
    'ai-integration-usage',
  ];
  for (const type of supportedTypes) {
    const definition = adminReportDefinitions[type as keyof typeof adminReportDefinitions];
    assert.ok(definition.label.length > 0);
    assert.ok(definition.description.length > 0);
    assert.ok(definition.fields.length > 0);
    assert.equal(new Set(definition.fields.map((field) => field.key)).size, definition.fields.length);
  }
});

test('admin report date presets return ISO calendar dates in ascending order', () => {
  for (const preset of ['today', 'last-7-days', 'last-30-days', 'this-month', 'previous-month', 'this-year'] as const) {
    const range = getReportDateRange(preset);
    assert.match(range.startDate, /^\d{4}-\d{2}-\d{2}$/);
    assert.match(range.endDate, /^\d{4}-\d{2}-\d{2}$/);
    assert.ok(new Date(range.startDate).valueOf() <= new Date(range.endDate).valueOf(), preset);
  }
});
