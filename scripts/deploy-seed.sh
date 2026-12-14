#!/usr/bin/env bash
set -euo pipefail

# Seeds the PRODUCTION database with demo data. This TRUNCATES all tables, so it asks first.

cd "$(dirname "${BASH_SOURCE[0]:-$0}")/.."
. scripts/prod-env.sh

printf "This WIPES all data in the prod spentowl DB. Type 'wipe' to continue: "
read -r ans
[ "$ans" = "wipe" ] || { echo "aborted"; exit 1; }

backup_prod_db preseed
PROD_DB_URL="$(prod_db_url)"
open_tunnel
(cd apps/api && DATABASE_URL="$PROD_DB_URL" FORCE_SEED=true bun run db:seed)
