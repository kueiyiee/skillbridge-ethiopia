# Development Setup

## Requirements

- Node.js 22.x, or 20.19+
- npm
- MySQL 8.0.16+ or MariaDB 10.11+ configured in `DATABASE_URL` (MySQL 8.4 LTS recommended)
- A unique `JWT_SECRET`; at least 32 characters is required in production

Use an isolated local database. Do not point local development at production. The app requires a supported MySQL-compatible server and has no mock or embedded database fallback. XAMPP MariaDB 10.11.19 is supported after passing the migration and integration checks; CI also runs the migration suite against MySQL 8.4.

## Install and Configure

```bash
npm install
```

Start **MySQL** in the XAMPP Control Panel. Copy `.env.example` to `.env` and configure `DATABASE_URL` for the local `skillbridge_db` database. The app database is created with `npm run db:create`; that command only creates it if absent. Create a separate `skillbridge_test` database for integration tests and give it a dedicated local user with privileges only on that database.

Uncomment/configure `TEST_DATABASE_URL` for `skillbridge_test`. The examples use placeholders; do not commit `.env`. For AI features, create keys from [OpenAI API keys](https://platform.openai.com/api-keys) and [Google AI Studio](https://aistudio.google.com/app/apikey), then set `OPENAI_API_KEY` and `GEMINI_API_KEY` only in the server `.env`. Do not copy keys into chat, source, Vite variables, logs, or documentation; revoke and replace any key previously exposed. Configure `AI_PRIMARY_PROVIDER` and `AI_FALLBACK_PROVIDER` as distinct `openai` or `gemini` values; defaults are OpenAI primary and Gemini fallback. Either provider may be primary, a single configured provider works by itself, and example placeholder values are treated as unconfigured. `OPENAI_MODEL` and `GEMINI_MODEL` optionally override `gpt-4.1-nano` and `gemini-3.8-flash`; confirm model access in the provider account. The default OpenAI model is the lower-latency nano variant for short assistant responses. Gemini structured generation uses the Google GenAI SDK Interactions API. `AI_REQUEST_TIMEOUT_MS` bounds each provider attempt to 1-25 seconds (12 seconds by default); at most one configured fallback attempt follows a temporary failure, so total provider wait is bounded to two attempt windows. Nexus streams validated-schema content through `/api/ai/nexus/query/stream`; conversations remain private and are never shared through a response cache. Startup validates provider names and checks configured account/model access without printing credentials. Never use a `VITE_` prefix or put keys in frontend configuration. With no keys, deterministic guidance is labeled as such. Fallback occurs only for timeouts, network errors, rate limits, and provider 5xx errors, not validation errors or content refusals. Provider latency logs contain provider, duration, first-token time, and validation status only; in-memory counters reset on restart and no prompt text is recorded. Optional `ML_SERVICE_URL` is not currently called by the application.

For a newly created, empty local development database, apply the checked-in baseline, then start the combined Express/Vite server:

```bash
npm run db:create
npm run db:migrate
npm run db:inspect
npm run dev
```

Use either the integrated `npm run dev` or the two-process `npm run dev:backend` and `npm run dev:frontend` setup; do not start both setups at once. The integrated command serves Express and Vite from one process on port 3000, with Vite's HMR WebSocket on port 24678. In the two-process setup, the backend does not create an embedded Vite server; the standalone Vite process serves the UI on port 5173 and proxies `/api` requests to `http://127.0.0.1:3000`. Set `API_PROXY_TARGET` in the shell if the backend uses a different URL. The selected ports must be available before startup; the server reports an explicit error if another process owns a required port.

Configure email verification (including `RESEND_API_KEY`, `OTP_FROM_EMAIL`, `EMAIL_OTP_SECRET`, and `EMAIL_VERIFICATION_URL`) before provisioning. The bootstrap email defaults to `admin@skillbridge.org`. Enter the password at a hidden prompt:

```powershell
$env:ADMIN_BOOTSTRAP_EMAIL = Read-Host "Administrator email"
$securePassword = Read-Host "Administrator password" -AsSecureString
$env:ADMIN_BOOTSTRAP_PASSWORD = [System.Net.NetworkCredential]::new("", $securePassword).Password
npm run admin:provision
Remove-Item Env:ADMIN_BOOTSTRAP_EMAIL, Env:ADMIN_BOOTSTRAP_PASSWORD
Remove-Variable securePassword
```

The provisioner maps a single existing administrator to the configured email/username and updates its password hash while preserving its ID, role, and related records. If it is already mapped and active, rerunning the command does not reset its password. Before a mapping update, it backs up the administrator row and user-linked records under ignored `.admin-backups/`. It refuses email/username conflicts, multiple administrators, and creating an account in a populated `users` table. Only when `users` is empty does it create the first administrator, active with `admin_manual` email-verification evidence recorded in the audit log. Passwords are hashed with Argon2id; legacy bcrypt hashes remain verifiable and are upgraded on successful login. The command never prints a password or hash and is not run automatically at application startup.

## Checks

```bash
npm run lint
npm test
npm run build
npm run build:server
```

`npm run db:inspect` is read-only and prints table counts. Confirm application tables are empty before adding real records or preparing an export. `npm test` runs database-independent unit tests. For integration tests, start XAMPP's MySQL service and provide the local test URL in `.env`:

```powershell
npm run test:integration
```

The integration command only accepts local MySQL-compatible servers and database names containing `test`; it applies migrations to that test database. Never use a production URL. `npm run build:server` creates the Passenger-compatible root `server.js`, `migrate.js`, and `admin-provision.js`.

## Startup and Troubleshooting

- Missing `DATABASE_URL`/`JWT_SECRET` stops startup with variable names only.
- A MySQL connection failure stops startup before opening the listener; check the host, port, URL-encoded password, database grants, TLS requirements, and host network access.
- Employer verification uploads use ClamAV at `CLAMAV_HOST:CLAMAV_PORT` (default port `3310`). Keep the scanner bound to a private interface and its malware definitions current. Development uploads may continue if ClamAV is missing or unavailable; the response and audit log identify them as unscanned. Production uploads fail closed until ClamAV returns a clean verdict.
- `/api/health` checks API liveness; `/api/health/ready` checks MySQL with `SELECT 1`.
- No command in the normal development/start flow applies migrations or seed data. Apply migrations explicitly to a verified fresh MySQL database only.
