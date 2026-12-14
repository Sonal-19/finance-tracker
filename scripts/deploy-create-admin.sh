#!/usr/bin/env bash
set -euo pipefail

# Creates (or promotes) an admin in the PRODUCTION database (via SSH tunnel to prod postgres).
# Set ADMIN_PASSWORD to choose the password (it also resets an existing account's).
# usage: [ADMIN_PASSWORD=...] bun run deploy:create-admin <email> <username> [name] [--master]

[ $# -ge 2 ] || { echo "usage: $0 <email> <username> [name]"; exit 1; }

cd "$(dirname "${BASH_SOURCE[0]:-$0}")/.."
. scripts/prod-env.sh

PROD_DB_URL="$(prod_db_url)"
open_tunnel
(cd apps/api && DATABASE_URL="$PROD_DB_URL" bun run db:create-admin "$@")
