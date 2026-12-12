import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { resolveEmployerDashboardSection } from './employer-navigation';

describe('employer dashboard navigation state', () => {
  it('resolves dedicated organization and recruitment views from dashboard URLs', () => {
    assert.equal(resolveEmployerDashboardSection('verification'), 'verification');
    assert.equal(resolveEmployerDashboardSection('branding'), 'branding');
    assert.equal(resolveEmployerDashboardSection('pipeline'), 'pipeline');
    assert.equal(resolveEmployerDashboardSection('document-verification'), 'document-verification');
  });

  it('falls back to the executive dashboard for invalid or not-yet-implemented sections', () => {
    assert.equal(resolveEmployerDashboardSection('document-centre'), 'overview');
    assert.equal(resolveEmployerDashboardSection('unknown'), 'overview');
    assert.equal(resolveEmployerDashboardSection(null), 'overview');
  });
});
