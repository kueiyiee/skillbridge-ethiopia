# Account session security

## Scope

The same central session service is used by Job Seeker, Employer, and Administrator accounts. Session controls are exposed in the shared Account Settings → Security section; role dashboards do not implement separate authentication.

## Device session registry

Migration: `20261129000200_auth_session_registry`.

Each successful password sign-in, completed TOTP sign-in, email-verification activation, and password-change session refresh creates a server-side session record linked to the JWT `jti`. Failed password sign-in attempts are also written to the platform audit log without storing the submitted email/username or password. The registry records:

- Browser family and operating system inferred from the User-Agent header.
- Device class (desktop, mobile, tablet, or unknown).
- IP address, masked in user and administrator views.
- Sign-in time, last authenticated activity, token expiry, and revocation time.

The User-Agent is untrusted client input. Browser and device labels are approximate and are not proof of device identity. IP addresses are personal data; views mask the address and the product must disclose the collection in its privacy notice. Do not use IP-derived location as a precise location signal.

Last activity is refreshed at most once per five minutes per authenticated session. The session registry does not store passwords, JWT values, MFA secrets, or biometric templates.

## Account controls

Authenticated account owners can:

- Review their latest 100 recorded sessions.
- Revoke one of their own other active sessions.
- Sign out all other registered sessions while keeping the current device signed in.
- Sign out everywhere. This increments the account authentication version, invalidating all outstanding JWT sessions including sessions created before the registry existed, then clears the current browser cookie.

A revoked session is rejected by the shared authentication middleware on its next API request. Revocation is persisted in MySQL and is not held in process memory.

## Administrator report

`GET /api/admin/security/sessions` is restricted to authenticated administrators. It returns the latest 100 (or requested 1–250) recorded sign-ins across all roles with masked IP addresses. It is read-only; administrators do not receive users' raw session identifiers and cannot silently impersonate a user or revoke another person's session from this report.

The report is a session activity record, not a SIEM, intrusion detection system, geolocation service, or threat score. It includes only sign-ins recorded after the migration and deployment. Existing pre-deployment tokens remain valid until expiry or a password/global sign-out invalidates them.

## API

| Method | Route | Access | Purpose |
|---|---|---|---|
| GET | `/api/auth/sessions` | Authenticated account owner | List own session history |
| DELETE | `/api/auth/sessions/:sessionId` | Authenticated account owner | Revoke one owned session |
| DELETE | `/api/auth/sessions/others` | Authenticated account owner | Revoke other active sessions |
| DELETE | `/api/auth/sessions/all` | Authenticated account owner | Invalidate every account session and sign out everywhere |
| GET | `/api/admin/security/sessions?limit=100` | ADMIN | Read-only platform sign-in report |

All routes use the existing HttpOnly same-site session cookie and shared role/authentication middleware. Responses are marked `Cache-Control: no-store`. Mutating routes use the existing MySQL-backed password-change rate limit.

## Deployment requirements

1. Back up the intended MySQL database and verify the database endpoint and engine/version.
2. Apply migrations through the project's normal migration process, including `20261129000200_auth_session_registry`.
3. Deploy the backend and frontend from the same reviewed release.
4. Test password login, TOTP login, email verification activation, current-session display, single-session revocation, sign-out-other-devices, sign-out-everywhere, and administrator report access.
5. Confirm that a revoked token receives an authentication failure and that a different account cannot read or revoke another account's sessions.

Do not deploy the new backend before the migration is applied: the authentication middleware and login flow now depend on the session registry table. Never run the migration against a local or production database until its target and a restorable backup are confirmed.
