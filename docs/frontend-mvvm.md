# Frontend MVVM Architecture

## Decision

The active React application in root `src/` adopts **Model–View–ViewModel (MVVM)** incrementally. This is a frontend presentation architecture inside the existing modular monolith; it does not replace the Express backend's controller/service/repository layering.

## Responsibilities

| MVVM part | Responsibility | SKILLBRIDGE location |
|---|---|---|
| View | Render UI, expose accessible interactions, forward user intent | `src/features/<feature>/pages/`, `components/` |
| ViewModel | Own view state, loading/error states, user-action orchestration and presentation derivation | `src/features/<feature>/viewmodels/` |
| Model | Domain types, feature repository contracts/adapters and data mapping | `src/features/<feature>/models/`, `shared/types/` |
| Transport | HTTP, cookies, response parsing and API error normalization | `src/services/api-client.ts` |

## Dependency direction

```text
View (React page/component)
  -> ViewModel (feature hook)
      -> Model (feature repository + shared domain types)
          -> API transport (src/services/api-client.ts)
              -> Express REST API
```

Views must not perform direct network requests or own multi-step business orchestration. ViewModels must not contain JSX or styling. Feature repositories must not import React. The shared API client remains the single HTTP transport boundary while it is split incrementally by domain; do not duplicate fetch/JSON/cookie handling in feature folders.

## Implemented reference slice: job discovery

- `src/features/jobs/models/job-discovery.repository.ts` owns the job-discovery data-access boundary.
- `src/features/jobs/viewmodels/useJobDiscoveryViewModel.ts` owns list/search state, loading and error states, refresh/search actions, and stale-request protection.
- `src/app/router.tsx` composes the ViewModel with the route shell and passes its state/actions to the landing and job-list views.

The request sequence guard ensures a slower earlier response cannot replace a newer search or refresh. Unmount invalidates pending responses.

## Rules for subsequent migrations

1. Move one feature at a time; keep route paths, API contracts, role checks and existing user workflows stable.
2. Create a feature `models/` boundary for domain-specific repository interfaces/adapters and mapping. Keep shared domain types in `shared/types/` only when genuinely shared.
3. Create `viewmodels/` hooks for asynchronous state, derived presentation data and user-intent orchestration.
4. Keep page components focused on rendering and event binding; extract large stateful workflows before cosmetic component splitting.
5. Do not create pass-through hooks or repositories without a clear ownership or testing benefit.
6. Do not duplicate API methods, validation schemas, constants, authorization rules or formatting helpers. Promote genuinely shared logic to an existing shared boundary.
7. Keep backend authorization authoritative. Hiding UI actions is not access control.
8. Add focused tests for repository mapping and ViewModel state transitions, including loading, error, empty, retry and out-of-order responses.
9. Preserve the existing root Vite build, `frontend/` planning blueprint, Passenger packaging and database migration history unless a coordinated migration explicitly changes them.

## Migration order

1. Job discovery (reference implementation).
2. Authentication/session state and AI Nexus provider orchestration.
3. Job details/application workflow.
4. Candidate and employer dashboards, then administration.
5. Split the oversized API transport by domain only after public API compatibility tests are in place.

This is an incremental migration. A feature is considered migrated only when its View, ViewModel and Model boundaries are in place and its existing behavior is covered by tests.
