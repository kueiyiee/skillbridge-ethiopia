# Dashboard design system

SKILLBRIDGE ET has three role-specific workspaces with one shared visual and interaction foundation.

## Role boundaries

- **Job Seeker — Career Workspace:** career profile, skill evidence, explainable job recommendations, applications, saved opportunities, messages, and learning progress.
- **Employer — Recruitment Workspace:** organization verification, vacancies, applicant pipeline, candidate discovery, interviews, messages, and hiring analytics.
- **Administrator — Governance Workspace:** employer verification decisions, user and job moderation, audit history, reports, and operational diagnostics.

Role-specific navigation and capabilities must remain distinct. Shared presentation components must never become a substitute for backend authorization.

## Employer workspace architecture

- `/dashboard/employer` is protected by the shared route guard and requires the `EMPLOYER` role. The dashboard keeps its selected view in the URL so workspace links remain shareable and browser navigation works.
- `EmployerDashboard` composes the existing employer profile, job, application, discovery, interview, messaging, analytics, and report features. It uses the shared API client; employer APIs enforce role, verification, ownership, and organization scoping in backend routes and repositories.
- The Executive Dashboard derives job and application stage counts, candidate totals, and job-performance rankings from the employer's loaded records. Upcoming interview/examination counts come from persisted recruitment events and show as unavailable when event analytics cannot be loaded.
- Interviews & Assessments now uses persisted organization-scoped recruitment events: scheduling selected applications advances eligible application stages and writes private in-app notices and immutable per-applicant PDF invitations in the same transaction. Rescheduling creates a new document version; cancellation notifies participants and revokes current invitation records. The employer calendar and event analytics read these same persisted event/message/document records.
- Organization identity and trust use the existing `employer_profiles` and `employer_verification_records` data. Private business documents are handled by the verification-documents module. Event invitations have their own immutable document/archive records and public QR verification; this is not yet a general employment-document archive or letter-generation service. Report PDFs continue to use their separate issued-report registry.
- The employer navigation groups these existing features into Overview, Organisation, Recruitment, Documents & Communication, Analytics & Reporting, and Account & Support. The employer Document Centre is a private, organisation-scoped archive of uploaded verification records with review feedback, search, status summaries, refresh, and authenticated download. Interview/examination invitations remain versioned records in the Interviews & Assessments workspace.

## Shared components

The reusable primitives live in `src/components/shared/DashboardPrimitives.tsx`.

- `DashboardPageHeader` standardizes page eyebrow, title, description, and action placement.
- `DashboardMetricCard` standardizes metric hierarchy and card spacing. It renders a native button when an action is supplied and a semantic article otherwise. Optional progress uses accessible progressbar attributes.

The Job Seeker, Employer, and Admin overview metrics now use the shared metric component. Employer and Admin page headings use the shared page header.

## Responsive navigation

- The Job Seeker workspace uses horizontally scrollable, keyboard-accessible mobile navigation.
- The Employer workspace uses collapsible, grouped desktop navigation and a collapsible mobile navigation panel; its desktop sidebar can also be compacted.
- The desktop sidebars remain in place on large viewports.
- Admin retains its dedicated responsive governance navigation and mobile dialog behavior.

Keep mobile navigation labels visible, provide focus indicators, expose the current section with `aria-current="page"`, and do not hide backend-unavailable sections behind misleading active controls.

## Visual and interaction standards

- Preserve the SKILLBRIDGE navy/cyan visual identity and ATMOS light/dark theme support.
- Use consistent spacing, typography hierarchy, borders, focus rings, and semantic status colors.
- Use native buttons for actions and native form controls for input.
- Give meaningful accessible names to icon-only controls and progress indicators.
- Provide loading, empty, error, and success states. Never represent failed data retrieval as a genuine zero.
- Keep data and authorization decisions in backend services. UI state is not a security boundary.

## Quality gates

Before merging dashboard changes:

1. Run `npm run lint`.
2. Run `npm test`.
3. Run `npm run build`.
4. Verify all three role dashboards at mobile, tablet, and desktop widths.
5. Test keyboard-only navigation, focus visibility, screen-reader labels, loading and API failure states.
6. Verify candidate, employer, and administrator permissions with backend tests and authenticated end-to-end workflows.

This document describes implemented shared UI foundations and expected quality gates. It does not certify production deployment, accessibility conformance, security, or performance.
