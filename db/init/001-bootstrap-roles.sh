#!/bin/sh
set -eu

psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" \
  -v migrate_password="${OPENCHURCH_DB_MIGRATE_PASSWORD:?OPENCHURCH_DB_MIGRATE_PASSWORD is required}" \
  -v app_password="${OPENCHURCH_DB_APP_PASSWORD:?OPENCHURCH_DB_APP_PASSWORD is required}" <<'EOSQL'
SELECT format('CREATE ROLE openchurch_migrate LOGIN PASSWORD %L', :'migrate_password')
WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'openchurch_migrate')\gexec

SELECT format('CREATE ROLE openchurch_app LOGIN PASSWORD %L', :'app_password')
WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'openchurch_app')\gexec

REVOKE CREATE ON SCHEMA public FROM PUBLIC;
GRANT USAGE, CREATE ON SCHEMA public TO openchurch_migrate;
GRANT USAGE ON SCHEMA public TO openchurch_app;

ALTER DATABASE openchurch_db OWNER TO openchurch_migrate;
ALTER SCHEMA public OWNER TO openchurch_migrate;

ALTER DEFAULT PRIVILEGES FOR ROLE openchurch_migrate IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO openchurch_app;
ALTER DEFAULT PRIVILEGES FOR ROLE openchurch_migrate IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO openchurch_app;
EOSQL