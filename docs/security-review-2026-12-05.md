# Dependency Security Review — 5 December 2026

## Scope and evidence

The initial PR CI run executed `npm audit --omit=dev --audit-level=high` and failed. It identified high-severity advisories in the resolved `react-router` and `ws` packages and a moderate `glob` advisory in the production dependency graph.

| Package | Initial locked version | Patched locked version | Finding |
|---|---:|---:|---|
| `react-router` | 7.18.4 | 7.18.7 | High-severity route-manifest denial of service and prototype-pollution advisories |
| `ws` | 8.22.0 | 8.23.1 | High-severity denial of service through unbounded automatic pong responses |
| `glob` | 7.2.3 | 14.0.7 | Moderate resource/ignore-pattern handling advisory |

Relevant advisories: [GHSA-2rq8-3rm6-2w8f](https://github.com/advisories/GHSA-2rq8-3rm6-2w8f), [GHSA-qhgm-jj2j-75wj](https://github.com/advisories/GHSA-qhgm-jj2j-75wj), [GHSA-37g9-w4hg-h9qr](https://github.com/advisories/GHSA-37g9-w4hg-h9qr), and [GHSA-c6wh-w8c3-cv3g](https://github.com/advisories/GHSA-c6wh-w8c3-cv3g).

## Remediation

The branch pins patched dependency lines through npm overrides and commits a regenerated lockfile. The resulting graph resolves `react-router@7.18.7`, `ws@8.23.1`, `glob@14.0.7`, and `minimatch@11.0.10`. ExcelJS remains on the existing 4.x line; no forced downgrade was used.

## Verification

The Node 22 GitHub runner completed successfully:

- Clean dependency installation from the regenerated lockfile.
- `npm audit --omit=dev --audit-level=high`.
- `npm test`, including ExcelJS report-export tests.
- `npm run lint`.
- `npm run build`.
- Chromium browser smoke tests against the production build.
- `npm run build:server`.
- MySQL integration tests against the disposable CI database.

The lockfile was committed as `aa86c8d7baebf2ebc669be512302625d32232a14`. Evidence: [dependency refresh and full verification](https://github.com/kueiyiee/skillbridge-ethiopia/actions/runs/47559825690).

This is a remediation record, not a security certification. A standard CI run using the committed lockfile is still required before merge. Re-run the audit against the final deployed artifact because transitive dependency graphs and advisories change over time.
