# Local Database Setup (XAMPP)

The backend uses Drizzle ORM and `mysql2`. Supported targets are MySQL 8.0.16+ and MariaDB 10.11+; MariaDB 10.11.19 is the XAMPP version verified for this setup. Do not use an older MariaDB release or run these steps against production.

## 1. Start MySQL in XAMPP

Open XAMPP Control Panel and start its **MySQL** module. Do not change XAMPP's port or authentication configuration for this guide. This workstation's local MySQL client verified that `root` connects without a password; verify your own installation before using an empty password.

## 2. Install and configure

From the repository root in Git Bash or the VS Code terminal:

```bash
npm ci
cp .env.example .env
```

In PowerShell, use `Copy-Item .env.example .env` instead of `cp`. Edit `.env` locally:

- Set `DATABASE_URL` to `mysql://root@127.0.0.1:3306/skillbridge_db` only if your local root account has no password. Otherwise use `mysql://root:YOUR_URL_ENCODED_PASSWORD@127.0.0.1:3306/skillbridge_db`; URL-encode reserved characters.
- Set a unique random `JWT_SECRET` and `MFA_ENCRYPTION_KEY`, each at least 32 characters.
- Set a separate `EMAIL_OTP_SECRET` of at least 32 characters and configure `RESEND_API_KEY`, `OTP_FROM_EMAIL`, and `EMAIL_VERIFICATION_URL` if you need administrator email verification.
- Keep bootstrap credentials out of Git. Set `ADMIN_BOOTSTRAP_EMAIL=admin@skillbridge.org`, optionally set `ADMIN_BOOTSTRAP_USERNAME`, and provide `ADMIN_BOOTSTRAP_PASSWORD` locally when explicitly running administrator setup.

`.env` is ignored by Git. Never print, commit, or send its secrets. The app does not create, migrate, or seed databases automatically at startup.

## 3. Create and migrate the database

Check that `DATABASE_URL` names the intended local database. The following creates the database only if it is absent; it does not drop or replace an existing one:

```bash
npm run db:create
npm run db:migrate
npm run db:inspect
```

`db:migrate` verifies the server version before creating migration metadata. The ordered migration set contains the MySQL baseline plus 17 follow-up migrations. If the target already contains application tables without a recognized migration record, the runner refuses to apply the baseline; stop and inspect/backup that database instead of forcing the migration.

## Verified Schema Inventory

The migration SQL is authoritative; `prisma/schema.prisma` is a legacy reference and does not generate the runtime schema. The 33 application tables currently created by the 18 migrations are:

```text
users, job_seeker_profiles, employer_profiles, employer_verification_records,
employer_verification_documents, skills, job_seeker_skills, jobs,
job_skill_requirements, job_applications, application_messages,
employer_message_batches, saved_jobs, skill_assessments,
skill_assessment_questions, skill_assessment_responses, skill_gap_results,
recommendations, employer_feedbacks, platform_audit_logs,
ai_nexus_conversations, ai_nexus_messages, email_verification_challenges,
auth_token_revocations, auth_login_rate_limits, password_reset_challenges,
issued_reports, user_mfa_factors, user_mfa_recovery_codes,
auth_mfa_challenges, platform_communications, platform_communication_receipts,
auth_sessions
```

The applied XAMPP schema has 45 foreign-key constraints and 29 non-primary unique indexes, including unique account email/username, profile ownership, application/job relationships, skill mappings, message receipts, OTP token hashes, and assessment response keys. Foreign-key delete/update behavior and named indexes are defined by the ordered migration SQL. `npm run db:inspect` and the integration suite verify the table inventory; integration tests also exercise orphan rejection and uniqueness.

## 4. Seed curated reference data

After migrations succeed:

```bash
npm run db:seed
npm run db:inspect
```

The seed command installs the curated skill catalog and assessment questions. It is safe to rerun and does not create fake users, employers, employees, or administrators.

## 5. Provision the first administrator

The protected bootstrap command uses the existing `ADMIN` role and Argon2id password hashing. It requires an email address of at most 64 characters and a password of at least 16 characters. Because this is a locally/operator-invoked administrator initialization, it records the email as operator-verified (`admin_manual`) and activates the account; no OTP or new authentication route is added.

In PowerShell, enter the password through a secure prompt:

```powershell
$env:ADMIN_BOOTSTRAP_EMAIL = Read-Host "Administrator email"
$securePassword = Read-Host "Administrator password (16+ characters)" -AsSecureString
$env:ADMIN_BOOTSTRAP_PASSWORD = [System.Net.NetworkCredential]::new("", $securePassword).Password
npm run admin:provision
Remove-Item Env:ADMIN_BOOTSTRAP_EMAIL, Env:ADMIN_BOOTSTRAP_PASSWORD -ErrorAction SilentlyContinue
Remove-Variable securePassword
```

In Git Bash:

```bash
read -r -p "Administrator email: " ADMIN_BOOTSTRAP_EMAIL
read -r -s -p "Administrator password (16+ characters): " ADMIN_BOOTSTRAP_PASSWORD
printf '\n'
export ADMIN_BOOTSTRAP_EMAIL ADMIN_BOOTSTRAP_PASSWORD
trap 'unset ADMIN_BOOTSTRAP_EMAIL ADMIN_BOOTSTRAP_PASSWORD' EXIT
npm run admin:provision
```

Start the app with `npm run dev`. Request an OTP for the admin email using the application's verification screen or:

```bash
curl -sS -X POST http://127.0.0.1:3000/api/auth/email-verification/request \
  -H "Content-Type: application/json" \
  --data '{"email":"your-admin-email@example.com"}'
```

Sign in using the configured username/email and password. When one administrator exists, the provisioner maps that same row and preserves its ID, role, and relationships, while setting it active with operator-verification evidence. Before updating it, the provisioner saves the user row and linked records under the ignored `.admin-backups/` directory. It stops on an email/username conflict or multiple administrators. It creates a first administrator only if the `users` table is empty, and refuses creation when any user rows exist. Access to `/api/admin/*` and `/admin` continues to use the existing authentication and `ADMIN` role authorization. Provisioning is an explicit command, not an application-startup action.

## 6. Run project checks

```bash
npm run lint
npm test
npm run build
npm run build:server
```

The database-independent `npm test` suite does not need XAMPP. The MySQL integration suite uses only a separate local database whose name contains `test`; configure `TEST_DATABASE_URL` for a disposable database before running:

```bash
npm run test:integration
```

Never point `TEST_DATABASE_URL` at `skillbridge_db` or production data.

## 7. Back up and restore

Create a backup outside the repository. `-p` prompts for the database user's password; press Enter only if the local account is confirmed to have no password:

```bash
mysqldump --single-transaction --default-character-set=utf8mb4 \
  -h 127.0.0.1 -P 3306 -u root -p skillbridge_db > skillbridge_db_backup.sql
```

Restore into a separately verified database (create that destination first); do not import over a database containing data you need:

```bash
mysql -h 127.0.0.1 -P 3306 -u root -p skillbridge_restore < skillbridge_db_backup.sql
```

Verify a restore with `npm run db:inspect` pointed at the restore database and run representative workflows before relying on it. Protect backup files as they may contain personal data.

## Troubleshooting

- **Connection refused:** confirm XAMPP's MySQL module is running and `DATABASE_URL` uses the actual host/port.
- **Access denied:** verify the local MySQL user's password/permissions; do not assume the password is empty.
- **Database missing:** run `npm run db:create` after checking the exact `DATABASE_URL`.
- **Unsupported version:** the migration runner supports MySQL 8.0.16+ or MariaDB 10.11+. It refuses older/unknown versions before creating the migration ledger.
- **Baseline refused:** do not drop tables or edit the migration ledger to bypass the check. Back up, inspect the schema, and reconcile its existing migration history first.
- **Administrator cannot sign in:** the bootstrap account intentionally starts inactive/unverified. Configure email delivery, request and complete the OTP, and verify that an administrator does not already exist. Never rerun bootstrap to reset credentials.
- **Migration error after starting:** preserve the database and migration ledger. Do not drop/truncate tables; capture the non-secret error and inspect which migration completed before taking further action.

See [database safety and migration details](docs/database.md) for schema and data-transfer notes.
