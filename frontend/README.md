# Frontend directory: architecture blueprint only

> **This directory is not the active application. Do not implement, build, deploy, or test the production UI from here.**

SKILLBRIDGE currently has one active browser application at the repository root. The production build is driven by the root `package.json`, `index.html`, `vite.config.ts`, and `src/` directory. The Express API lives in `backend/src/`.

## Source-of-truth map

| Concern | Active location |
|---|---|
| React application and routes | `src/app/` and `src/features/**/pages/` |
| Shared UI and design system | `src/components/` and `src/styles/` |
| Browser API client | `src/services/api-client.ts` |
| Express composition | `backend/src/app.ts` |
| Backend feature modules | `backend/src/modules/` |
| Database and migrations | `backend/src/infrastructure/database/` |
| Shared contracts | `shared/types/` |
| Production build and deployment | Root `package.json`, `vite.config.ts`, `deployment/`, and hosting configuration |

## Dashboard inventory

The active router in `src/app/router.tsx` exposes exactly three role dashboards:

1. **Job Seeker** — `/dashboard/seeker` — `src/features/candidates/pages/JobSeekerDashboard.tsx`.
2. **Employer** — `/dashboard/employer` — `src/features/employers/pages/EmployerDashboard.tsx`.
3. **Administrator** — `/admin` — `src/features/admin/pages/AdminDashboard.tsx`.

Tabs, panels, and sections inside these dashboards are not additional dashboards. Do not create a fourth role dashboard unless the product requirements and access model are deliberately revised.

## About the scaffolded files here

This directory records a possible future frontend organization. Its scaffolded source files are not part of the root build, are excluded from the root TypeScript project, and are not executed by CI. The former placeholder specs under `frontend/e2e/` have been removed. The real browser smoke suite is maintained at `tests/e2e/browser-smoke.test.ts`, runs against the built production SPA, and is executed in CI with Chromium.

Any future migration of the active frontend into this directory requires a separately reviewed migration plan covering Vite entry points, TypeScript configuration, imports, CI, tests, Vercel build settings, and cPanel/Passenger compatibility. Until that migration is approved and completed as one coordinated change, keep all active frontend implementation in root `src/`.

See [the system architecture specification](../docs/architecture.md) and [the root project README](../README.md) for the authoritative runtime description.
