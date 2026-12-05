# Frontend MVVM Architecture

## Architecture decision

The active React application in root `src/` adopts **Model–View–ViewModel (MVVM)** incrementally. MVVM is the frontend presentation architecture; it does not replace the existing Express controller/service/repository layering.

## Responsibilities

| Element | Responsibility | SKILLBRIDGE location |
|---|---|---|
| View | Render UI, expose accessible interactions, forward user intent | `src/features/<feature>/pages/` and `components/` |
| ViewModel | Own view state, loading/error states, presentation derivation and user-action orchestration | `src/features/<feature>/viewmodels/` |
| Model | Domain types, feature repositories, input normalization and data mapping | `src/features/<feature>/models/`, `shared/types/` |
| Transport | HTTP, cookies, response parsing and API error normalization | `src/services/api-client.ts` |

## Dependency direction

```text
View (React page/component)
  -> ViewModel (feature hook)
      -> Model (feature repository + domain types)
          -> API transport (src/services/api-client.ts)
              -> Express REST API
```

Views should not perform direct network requests or own multi-step data orchestration. ViewModels must not contain JSX or styling. Feature repositories must not import React. The shared API client remains the single HTTP transport boundary; feature repositories delegate to it rather than duplicating fetch, cookie, parsing or error-handling code.

## Reference implementation: job discovery

- `src/features/jobs/models/job-search.filters.ts` owns the job-search filter contract and pure input normalisation.
- `src/features/jobs/models/job-discovery.repository.ts` owns the feature data-access boundary and delegates HTTP to the shared API client.
- `src/features/jobs/viewmodels/useJobDiscoveryViewModel.ts` owns list/search state, loading/error states, refresh/search actions and stale-request protection.
- `src/app/router.tsx` composes the ViewModel with the route shell and passes state/actions to the landing and job-list views.
- `src/features/jobs/models/job-search.filters.test.ts` verifies empty-filter handling, trimming, the `All` city sentinel and structured filter preservation.

Separate request sequence counters prevent an older search from replacing a newer search and prevent an old list refresh from overwriting the current list request. Clearing a search invalidates its pending request. Unmount invalidates both request streams.

## Rules for subsequent migrations

1. Migrate one feature at a time; preserve routes, API contracts, role checks, persistence behavior and user workflows.
2. Create a feature `models/` boundary for domain-specific repository interfaces/adapters and mapping. Keep genuinely shared contracts in `shared/types/`.
3. Create `viewmodels/` hooks for asynchronous state, derived presentation data and user-intent orchestration.
4. Keep page components focused on rendering and event binding; extract stateful workflows before cosmetic component splitting.
5. Do not create pass-through hooks or repositories without a clear ownership, reuse or testing benefit.
6. Do not duplicate API methods, validation schemas, constants, authorization rules or formatting helpers.
7. Backend authorization remains authoritative. Hiding a button or route in the browser is not access control.
8. Add focused tests for repository mapping and ViewModel state transitions, including loading, error, empty, retry and out-of-order responses.
9. Preserve the root Vite build, `frontend/` planning blueprint, deployment packaging and database migration history unless a coordinated migration explicitly changes them.

## Migration order

1. Job discovery (reference implementation).
2. Authentication/session state and AI Nexus provider orchestration.
3. Job details and application workflow.
4. Candidate and employer dashboards, then administration.
5. Split the oversized API transport by domain only after API compatibility tests are in place.

This is an incremental migration, not a claim that every frontend feature already follows MVVM. A feature is considered migrated only when its View, ViewModel and Model boundaries are in place and its existing behavior is covered by tests.
