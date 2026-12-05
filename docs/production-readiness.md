# Production Readiness Checklist

This document separates code-level checks from operational checks that cannot be certified by repository CI alone.

## Implemented in the repository

- [x] React/Vite browser app and Express API are organized as one modular monolith.
- [x] MySQL access is centralized through the Drizzle/mysql2 adapter.
- [x] Startup checks required configuration and database connectivity; it does not run migrations or seed data.
- [x] Authentication, role checks, employer verification gates, request validation, and audit workflows are implemented in backend modules.
- [x] Security response headers are applied centrally; HSTS is emitted only for secure production requests.
- [x] Shared MySQL rate limiting covers global authentication/AI gates plus admin governance, profile-image uploads, AI generation, employer messaging/report exports, candidate assessments, public report verification, and employer document review/upload limits.
- [x] Employer verification documents are size/type/signature checked, malware-scanned before persistence, stored outside the public static directory, and served through authenticated admin routes.
- [x] CI runs dependency audit, unit tests, TypeScript validation, frontend/server builds, and isolated MySQL integration tests.

## Remaining engineering work

- [x] Remove inactive placeholder E2E specs and add a real Chromium browser smoke test against the production build; CI verifies unauthenticated direct navigation to all three role-dashboard routes redirects to the sign-in form.
- [ ] Expand browser coverage to registration, login/MFA, jobs, applications, messaging, employer verification, and admin workflows using isolated test accounts and API fixtures.
- [x] Add ClamAV TCP INSTREAM scanning before employer verification documents are persisted; production uploads fail closed when the scanner is missing/unavailable and infected files are rejected.
- [ ] Operate a private, monitored ClamAV service with current signatures, durable quarantine/retention, and incident response; application code alone cannot provision or maintain the scanner host.
- [x] Add an initial Content-Security-Policy-Report-Only header with current inline theme and Google Fonts allowances.
- [ ] Collect and review real browser CSP reports; remove unsafe inline allowances using nonce/hash-based script policy, then enforce CSP only after validation.
- [x] Move feature-level rate limits from process-local memory to the shared MySQL store so limits are consistent across API instances.
- [x] Fail closed for production profile-image and employer-document uploads unless the operator explicitly confirms durable storage via UPLOAD_STORAGE_DURABLE=true. Render defaults to false until a persistent disk/object storage is configured.
- [ ] Add upload retention, storage-capacity monitoring, backup, restore, and orphan-file reconciliation procedures.
- [ ] Add route-level pagination/filtering where API inventory documents current unbounded collections.
- [ ] Add production-grade observability: error aggregation, uptime/latency alerts, database connection/pool metrics, and AI provider failure metrics.
- [ ] Add a documented disaster-recovery exercise and verify that backups can be restored.

## Hosting and release gates (must be completed on the actual host)

- [ ] Confirm the hosting provider's Node.js version, Passenger startup path, assigned port, process model, and reverse-proxy topology.
- [ ] Confirm `trust proxy` matches the actual trusted proxy chain; do not widen it blindly. Verify client IP handling for rate limiting from the deployed network.
- [ ] Confirm TLS is enforced before enabling HSTS, and verify secure cookies and same-origin frontend/API behavior.
- [ ] Configure protected production secrets and rotate any credentials that may have been exposed. Never put secrets in frontend variables or deployment archives.
- [ ] Provision a dedicated MySQL database/user with least privilege and provider-required TLS. Do not point the MySQL app at the legacy PostgreSQL database.
- [ ] Take a verified database backup before any schema change; apply migrations explicitly during a controlled maintenance window.
- [ ] Configure the private verification-document directory outside the public web root with restricted ownership and permissions.
- [ ] Run health/readiness checks and authenticated smoke tests after deployment.
- [ ] Verify registration, OTP, login, password recovery, role isolation, employer verification, document access, job posting, applications, messaging, AI fallback, and admin audit workflows using non-production test accounts.
- [ ] Confirm monitoring, alert routing, backup retention, restore procedure, and rollback plan.

## Important status

A green GitHub Actions run proves only the workflows executed by CI. It does not prove production deployment, production database compatibility, malware scanning, CSP enforcement, backup recoverability, or security certification. Do not label the system production-ready until the applicable engineering and hosting gates above have been completed and evidenced.


## Latest verification record — 5 December 2026

The initial PR CI run exposed high-severity advisories in `react-router` and `ws`, plus a moderate `glob` advisory in the production dependency graph. The branch now pins patched dependency lines and contains a regenerated lockfile: `react-router@7.18.7`, `ws@8.23.1`, and `glob@14.0.7`.

The dependency-refresh workflow passed clean installation, production dependency audit, unit tests, TypeScript validation, frontend production build, Chromium browser smoke tests, backend bundle build, and MySQL integration tests against a disposable CI database. The lockfile was generated by npm on the Node 22 CI runner and committed. A final standard CI run using the committed lockfile (without the temporary lock-generation step) is still required before merge. This verification does not certify production hosting, production data, backups, monitoring or external security controls.
