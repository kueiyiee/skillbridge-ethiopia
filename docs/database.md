# Database Operations

## Runtime

The application uses a Drizzle ORM adapter with the mysql2 driver at `backend/src/infrastructure/database/drizzle.ts`. Supported targets are MySQL 8.0.16+ (MySQL 8.4 LTS recommended) and MariaDB 10.11+. The migration runner checks the server version before creating migration metadata. MariaDB 10.11.19 is the XAMPP compatibility target used for local verification. The app connects before Express listens, uses parameterized statements and transactions, and closes the connection pool during shutdown. `/api/health/ready` runs `SELECT 1`.

Set `DATABASE_URL` to a MySQL URL supplied by the host. Do not put real credentials in source control or chat; URL-encode reserved characters in the password. The application does not migrate, seed, or reset a database during startup.

## Schema and Migrations

`prisma/migrations/20261012000100_mysql_baseline/migration.sql` is the MySQL baseline. The migration runner records completed migrations in `skillbridge_migrations`; it recognizes a successful legacy Prisma baseline and refuses to apply the baseline to an untracked database that already contains application tables. `prisma/schema.prisma` is retained as a legacy reference and does not generate the runtime client. PostgreSQL schema and migration archives are excluded from the application source and must never be deployed to MySQL.

The MySQL baseline uses InnoDB-compatible types and `utf8mb4_unicode_ci`. That collation is case-insensitive, so unique email and skill-name comparisons are also case-insensitive. Review this behavior against production data before import. Long-form text and JSON-encoded snapshots use `TEXT`; ETB salary fields remain integers, matching existing validation and application behavior.

For local setup, set `DATABASE_URL`, then run `npm run db:create`, `npm run db:migrate`, and `npm run db:inspect`. Creation is idempotent and only creates the target if absent. Inspection is read-only. Never run the baseline against a populated, untracked database. The application does not migrate, seed, or reset a database during startup.

The admin-auth migration adds a nullable unique username to `users` and an `auth_token_revocations` table. It preserves existing rows and applies once through the migration ledger.

The admin-management migration adds nullable archive timestamps to users, employers, jobs, verification records, and applications. Run `npm run db:migrate` against the intended supported MySQL database before using the admin Data Management workspace; archived rows are hidden from normal workflows and can be restored by an administrator.

The email-verification-evidence migration adds nullable `users.emailVerifiedAt` and changes the default for future `users.emailVerified` values to false. It does not rewrite existing account flags or timestamps. The admin user directory reports `Action required` when a legacy flag conflicts with, or lacks, recognized verification evidence; administrators must review those records individually. Public registration still cannot grant the `ADMIN` role. The protected `npm run admin:provision` command reads `ADMIN_BOOTSTRAP_EMAIL` and `ADMIN_BOOTSTRAP_PASSWORD`, requires a password of at least 16 characters, and stores an Argon2id hash. If exactly one administrator exists, it maps the existing row in place, preserving the ID, role, account state, and related records after backing them up under the ignored `.admin-backups/` directory. It refuses email conflicts and ambiguity. It creates an inactive/unverified first administrator only if the `users` table is empty; it will not create one when user rows exist. The command is explicit and is never run automatically at startup. See the repository-root [DATABASE_SETUP.md](../DATABASE_SETUP.md) for recovery-safe steps.

The application-messaging migration adds application-linked message records. The employer recruitment workflow migration (`20261025000200_employer_recruitment_workflow`) adds `SHORTLISTED` and `HIRED` application statuses, plus idempotency records and a message-batch reference for private bulk delivery. Apply it with `npm run db:migrate` to the intended supported MySQL database before deploying the updated employer workflow. Migrations are not applied automatically at startup; do not run them against an unknown or production database without an approved deployment and backup plan.

## Export

Create exports outside the application repository because database dumps can contain personal information. For MySQL-compatible local servers, use `mysqldump --single-transaction --default-character-set=utf8mb4 -h 127.0.0.1 -P 3306 -u root -p skillbridge_db > skillbridge_db_export.sql`; enter the password at the prompt. Keep the dump in protected storage and verify it by importing into a separate disposable database before relying on it. The current XAMPP server is MariaDB 10.11.19.

## PostgreSQL Data Transfer Status

The prior PostgreSQL database has not been exported or migrated. Keep it backed up and unchanged. A production transfer still requires a consistent PostgreSQL backup, an explicit type/data transformation, import into a separate MySQL database, and verification of record counts, IDs, relationships, timestamps, unique constraints, and representative application workflows. No automatic transfer script is included or has been run.

The previous PostgreSQL endpoint on port `5432` was not reachable from the development machine. XAMPP's MariaDB server and passwordless local `root` authentication have been verified, but a database connection, migration deployment, and workflow tests must still succeed before claiming the app is operational.

## Test Safety

`npm test` runs database-independent unit tests. `npm run test:integration` requires `TEST_DATABASE_URL`; it rejects non-MySQL URLs, non-local hosts, and database names without `test`, applies migrations to that target, and uses fixed test fixtures. Use only a disposable local MySQL/MariaDB test database documented in [development setup](development-setup.md).

Never run destructive migration commands, `DROP`, or `TRUNCATE` against production. Keep the original PostgreSQL backup until the MySQL deployment and data reconciliation are formally accepted.

See [cPanel deployment](deployment-cpanel.md) for hosting setup.
