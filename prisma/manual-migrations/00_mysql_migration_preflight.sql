-- SKILLBRIDGE ETHIOPIA — READ-ONLY MYSQL/MARIADB MIGRATION PREFLIGHT
-- Run this file FIRST in phpMyAdmin, with the intended existing database selected.
-- It changes NOTHING. Do not run the apply script unless all checks pass.
SELECT
  DATABASE() AS selected_database,
  VERSION() AS database_version,
  @@version_comment AS database_distribution,
  @@default_storage_engine AS default_storage_engine;

SELECT
  COUNT(*) AS users_table_exists,
  MAX(engine) AS users_table_engine
FROM information_schema.tables
WHERE table_schema = DATABASE()
  AND table_name = 'users';

SELECT
  COUNT(*) AS auth_version_column_exists
FROM information_schema.columns
WHERE table_schema = DATABASE()
  AND table_name = 'users'
  AND column_name = 'authVersion';

SELECT
  COUNT(*) AS migration_registry_exists
FROM information_schema.tables
WHERE table_schema = DATABASE()
  AND table_name = 'skillbridge_migrations';

-- REQUIREMENTS BEFORE APPLY:
-- 1. selected_database must be the correct existing SKILLBRIDGE database.
-- 2. Use MySQL 8.0.16+ (MySQL 8.4 recommended) or MariaDB 10.11+.
--    MariaDB 10.11.19 is the XAMPP compatibility target verified by this project.
-- 4. users_table_exists must be 1 and users_table_engine must be InnoDB.
-- 5. auth_version_column_exists must be 1.
-- 6. A restorable backup must already exist.
-- If any condition is false or uncertain, STOP and do not run the apply script.
