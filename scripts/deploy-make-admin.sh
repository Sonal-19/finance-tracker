#!/usr/bin/env bash
set -euo pipefail

# Sets a user's role in the PRODUCTION database (via SSH tunnel to prod postgres).
# usage: bun run deploy:make-admin <email> [user|admin]

[ $# -ge 1 ] || { echo "usage: $0 <email> [user|admin]"; exit 1; }

cd "$(dirname "${BASH_SOURCE[0]:-$0}")/.."
. scripts/prod-env.sh

PROD_DB_URL="$(prod_db_url)"
open_tunnel
(cd apps/api && DATABASE_URL="$PROD_DB_URL" bun run db:make-admin "$@")
