# Three-Dashboard UX and Production Readiness

Review date: 5 December 2026  
Scope: Employee/job-seeker, employer, and administrator dashboard surfaces in the active root `src/` application.

## Delivery status

This document is an implementation and release checklist, not a claim that the dashboards are production-certified or have achieved a numerical quality score.

### Completed in this change

- Added a shared, accessible messaging workspace for the employee and employer dashboards.
- Separated application-specific recruitment conversations from general account-to-account messages and platform announcements using labelled tabs.
- Only the selected messaging channel is mounted. This prevents both inbox implementations from independently polling/loading while hidden.
- Preserved the existing application conversation components and APIs; no message data model or backend contract was replaced.
- Employer deep links containing `applicationId` or `applicationIds` select the applicant-conversation channel so notification navigation continues to reach the intended workflow.
- Employee and employer dashboard initial-data loaders now use request sequencing and unmount invalidation, preventing stale asynchronous responses from overwriting a newer refresh or updating an unmounted dashboard.
- Added keyboard navigation for the channel tabs (Left/Right, Home, End), selected-state semantics, tab/panel relationships, and visible focus styling.

## Dashboard-specific review

### Employee / job seeker

Existing functional areas include overview, recommendations, applications, messages, saved jobs, skills, and career roadmap. Profile editing, job saving, skill assessment, and milestone progress are present in the active dashboard implementation.

Remaining validation and improvement:
- Add authenticated end-to-end journeys for profile completion, recommendation review, job saving, application submission/status tracking, skill assessment, and message/invitation responses.
- Validate application status history and timestamps against persisted server data.
- Test recommendation explanations and ensure any match score has a transparent, documented calculation.
- Verify mobile navigation, long application lists, keyboard operation, screen-reader announcements, and empty/error/retry states.
- Review career-roadmap persistence and cross-device consistency.

### Employer

Existing functional areas include organisation verification, job creation/editing/status management, applicant review and status transitions, candidate discovery, interviews, analytics, reports, and messaging.

Remaining validation and improvement:
- Add authenticated end-to-end journeys for organisation verification, document upload/review, job lifecycle, applicant status transitions, interviews, and report exports.
- Validate candidate discovery filters, privacy/consent enforcement, and employer authorization at the API boundary.
- Add/verify resume preview and secure download, structured screening, internal notes, candidate comparison, and interview scheduling where the backend supports them.
- Verify analytics definitions, reporting windows, denominators, pagination and export consistency.
- Exercise high-volume applicant lists and mobile table/card behaviour.

### Administrator

Existing functional areas include employer verification, user management, job moderation, data management, audit logs, communications, security intelligence, system diagnostics, AI integrations, reports, and settings.

Remaining validation and improvement:
- Break the large administrator page into feature-owned View, ViewModel and Model modules without changing authorization or business behaviour.
- Add authenticated end-to-end journeys for verification decisions, user moderation, job moderation, audit search, communications, diagnostics, and report generation/export.
- Verify every sensitive mutation creates the intended immutable audit record and that unauthorized roles cannot call the same APIs.
- Audit dialog focus trapping, Escape behaviour, focus restoration, keyboard navigation, confirmation copy, and destructive-action safeguards.
- Ensure monitoring values are persisted or clearly labelled as process-local/diagnostic. Never present ephemeral counters as historical analytics.

## Shared release gates

The dashboards should not be declared production-ready until all of the following are evidenced:

1. Authenticated browser tests for each role, with isolated test accounts and deterministic fixtures.
2. Positive and negative authorization tests for every sensitive role-specific API operation.
3. Responsive checks at 360, 390, 768, 1024, 1440 and 1920 CSS pixels.
4. WCAG 2.2 AA review covering keyboard access, focus visibility, labels, names, contrast, dialogs, status announcements and target sizes.
5. Performance measurements using real production-like data and documented Core Web Vitals.
6. API pagination and bounded queries for all potentially large collections.
7. Observability, alerting, database pool metrics, backup/restore evidence, upload retention and malware-scanner operations.
8. Deployment verification for TLS, cookies, proxy trust, secrets, durable storage, database migrations and rollback.
9. No fake dashboard metrics, sample records presented as live data, or actions that appear enabled but have no supported backend operation.

## Quality principle

A dashboard is complete only when its interface, API authorization, persisted data, failure states, accessibility, and automated tests agree. A successful TypeScript build or unauthenticated route smoke test is necessary but insufficient evidence of production readiness.
